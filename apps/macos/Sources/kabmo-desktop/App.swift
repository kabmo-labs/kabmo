/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The shell's application: one window, one bridge, two facts it owns.
 *
 * **This file is `App.swift`, not `main.swift`, and that is a Swift rule rather
 * than a preference.** A file named `main.swift` is compiled as TOP-LEVEL CODE,
 * and `@main` is rejected inside a module that contains any — "error: 'main'
 * attribute cannot be used in a module that contains top-level code". Measured
 * on the release runner (Swift 6.1.2), where it failed the macOS build; a newer
 * local toolchain (6.4) accepts it, which is exactly why this was not caught
 * before the pipeline ran.
 *
 * What it deliberately does NOT do:
 *
 * - **It never sets `KABMO_DATA_DIR`.** The managed server inherits the
 *   environment, so its database stays where `kabmo serve` puts it (`~/.kabmo`)
 *   and `kabmo status` keeps seeing the instance the window is on.
 * - **It does not pass `--tray`.** The server would raise a second icon.
 * - **It never proxies.** Every WebSocket upgrade is origin-checked against the
 *   `Host` header (`lib/http/same-origin.ts`), so a custom scheme in front of the
 *   server answers 403 on the realtime, terminal and dictation sockets. The
 *   webview loads the real `http://host:port` URL.
 */

import AppKit
import UserNotifications
import WebKit

import KabmoDesktop

@main
struct KabmoDesktopApp {
  static func main() {
    let app = NSApplication.shared
    app.setActivationPolicy(.regular)
    // The name macOS shows in the menu bar, the Dock and Force Quit comes from
    // the BUNDLE when the app is launched from one, and from the executable's
    // own name when it is not. `swift run kabmo-desktop` therefore put
    // "kabmo-desktop" in the menu bar, which no user should ever see.
    //
    // There is no `NSApplication.applicationName` to set (checked: the selector
    // does not exist), so the process is renamed — that is the value AppKit
    // reads for a non-bundled launch. Harmless inside the .app, where the plist
    // wins anyway.
    setProcessName("Kabmo")
    let delegate = AppDelegate()
    app.delegate = delegate
    // Held for the process's life: `NSApplication.delegate` is weak.
    withExtendedLifetime(delegate) {
      app.run()
    }
  }
}

/**
 Name the app for a launch that is not from a bundle.

 `NSApplication` has no `applicationName` on this SDK (checked: the selector does
 not exist) and `ProcessInfo.processName` is read-only, so the only thing a
 process can state for itself is the `NSApplicationName` default — which is what
 AppKit consults when there is no `CFBundleName` to read. Inside the `.app` the
 plist wins, so this is a no-op there and the difference is invisible.

 Verified: the raw binary still reports `kabmo-desktop` to `NSRunningApplication`,
 because that value comes from the executable's own file name. Nothing in-process
 can change it, which is why the `.app` — where the executable IS named `Kabmo` —
 is the supported way to run this.
 */
private func setProcessName(_ name: String) {
  UserDefaults.standard.set(name, forKey: "NSApplicationName")
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, ShellCommandHost, WKNavigationDelegate,
  ShellMenuActions, NSMenuItemValidation {
  private var window: ShellWindow!
  private var webView: DropWebView!
  private var supervisor = Supervisor()
  private var store: ServerStore!
  private var pendingBootURL: String?
  /// Strong reference to the message handler (the content controller's is weak).
  private var bridgeHandler: BridgeHandler?
  /// Same rule for the upload-`accept` relay: a temporary handler is
  /// deallocated before the first click and every report goes nowhere.
  private var uploadRelayHandler: UploadAcceptRelay?
  private var splash: SplashView?
  /// The deferred quit: stop every child server, then answer AppKit.
  ///
  /// Built in `applicationDidFinishLaunching`, when the supervisor exists. The
  /// delivery route is the whole reason it is a type rather than three lines
  /// here — see `TerminateCoordinator` for the measured failure it replaces
  /// (Quit never completing because the reply was handed to the main actor).
  private var terminator: TerminateCoordinator?
  /// What the launch splash is showing. Owned here because the window outlives
  /// every navigation; `SplashView` only draws it.
  ///
  /// It starts CONNECTING, not `done`: the window is on screen before `boot()`
  /// runs, and a splash that began hidden left the first frames as a bare paper
  /// rectangle — the exact blank start the splash exists to cover.
  private var loading = SplashState.connecting
  /// The address the web view has FINISHED on, latched by `didFinish`.
  ///
  /// `webView.url` is the document being loaded, not the one on screen, so it
  /// cannot answer "was this the same page?" — that answer has to be recorded
  /// when a load completes, before the next one starts.
  private var shownURL: String?
  /// Which main-frame load last began, so a readiness probe can reject an
  /// answer meant for a document that has since been replaced.
  ///
  /// Not a URL comparison: the console is an SPA, and `history.replaceState`
  /// (the cold-start session restore adds `?sessionId=`) moves `webView.url`
  /// without loading a document — measured on macOS 27, `didFinish` read `/`,
  /// the URL moved one turn later, and a URL guard discarded the live page's
  /// answer, leaving the splash at 100% until a manual reload.
  private var loads = SplashState.LoadGeneration()
  /// Same-document `webView.url` updates (`pushState`/`replaceState`), so
  /// `shownURL` stays the address of the document actually on screen.
  ///
  /// `didFinish` can latch the pre-history address: the module script's
  /// `replaceState` runs before the load event, but the view's URL propagates
  /// one turn later. Without this the console's own Reload compared its
  /// current address against the stale latch and never re-showed the splash.
  private var urlObservation: NSKeyValueObservation?
  /// The progress observation feeding the bar. `estimatedProgress` is KVO-only:
  /// `WKNavigationDelegate` reports started, finished and failed, and NOTHING in
  /// between — a delegate-only shell draws a bar that jumps from indeterminate to
  /// gone, which is the "did it hang?" state the splash exists to remove.
  private var progressObservation: NSKeyValueObservation?
  /// The files the OS handed over that the page has not taken yet.
  ///
  /// Filled by `application(_:openFiles:)` — which AppKit calls BEFORE
  /// `applicationDidFinishLaunching` on a cold start — and drained on every
  /// load finish, because that is the first moment a page can answer.
  private let openedPaths = OpenPathQueue()
  /// The session a notification tap named, held until the page can take it.
  private var pendingNotificationSession: String?
  /// The `accept` of the upload control that was last clicked.
  ///
  /// `WKUIDelegate`'s `runOpenPanel` is told the PARAMETERS of the control but
  /// not which attributes it carried, so the page reports `accept` on a capture
  /// click (see `uploadAcceptScript`) and the delegate reads it back here.
  private let uploadAccept = UploadAcceptStore()
  /// The `WKUIDelegate`: the file panel and where a popup goes. Built in
  /// `buildWindow`, when the window it presents over exists.
  private var shellUI: ShellUIDelegate?
  /// The download delegate. The web view does not start a transfer without one,
  /// so a `download` link was dead until this existed.
  private var shellDownloads: ShellDownloads?

  /// Say that a download failed.
  ///
  /// A transfer that fails silently is the exact symptom the control had before
  /// this shell handled downloads at all ("the button does nothing"), so the
  /// failure is stated where the user clicked.
  private func reportDownloadFailure(_ message: String) {
    let alert = NSAlert()
    alert.messageText = "The file could not be downloaded."
    alert.informativeText = message
    alert.alertStyle = .warning
    if window != nil, window.isVisible {
      alert.beginSheetModal(for: window)
    } else {
      alert.runModal()
    }
  }
  /// True once a page has finished a load, so a flush is worth attempting.
  private var pageReady = false

  /// What the shell reports about itself, once, before the page asks anything.
  ///
  /// The version is READ from the bundle, never written here: `version.properties`
  /// is the one place it is declared, `scripts/build-app.sh` fills
  /// `CFBundleShortVersionString` from it, and a literal in this file was a
  /// second number that drifted — the release pipeline bumped the properties file
  /// to `0.2.0` while the app went on reporting `0.1.0` to the console.
  ///
  /// Empty from a `swift run` binary, which has no bundle; the page reads that as
  /// "this shell cannot say", so no update is offered rather than a bogus one.
  private static var desktopInfo: DesktopInfo {
    DesktopInfo(
      platform: "macos",
      shellVersion: ShellVersion.current(),
      arch: shellArch,
      overlayTitlebar: true,
      trafficLightInset: "5rem"
    )
  }

  /**
   The architecture this binary was BUILT for.

   A compile-time answer, because Swift has no runtime one — and it is the right
   answer for a Rosetta launch too: the process is running the x86_64 slice, so
   the x64 artifact is the one that can replace it without changing how it runs.
   */
  private static var shellArch: String {
    #if arch(arm64)
    return "arm64"
    #else
    return "x64"
    #endif
  }

  /**
   Take the files the LAUNCH carried, before the window exists.

   `open -a Kabmo report.pdf` puts the path on argv, and AppKit delivers
   `application(_:openFiles:)` for a double-click — both before
   `applicationDidFinishLaunching` on a cold start. Queueing here (rather than in
   `didFinishLaunching`) is what keeps a launch-by-document in order: the paths
   exist before the web view is built, so the first load finish can hand them
   over instead of the file arriving a navigation late.
   */
  func applicationWillFinishLaunching(_ notification: Notification) {
    openedPaths.add(launchPaths(from: ProcessInfo.processInfo.arguments))
  }

  /**
   A file the OS asked this app to open — a double-click in Finder, an
   "Open With → Kabmo", a drop on the Dock icon.

   Always answered `.success`: the tab may still fail (a binary, a file past the
   editor's ceiling), but that refusal belongs on the console where it can be
   read. Answering `.failure` here would make Finder show its own "cannot open"
   dialog and the page would never explain what actually went wrong.
   */
  func application(_ sender: NSApplication, openFiles filenames: [String]) {
    openedPaths.add(filenames)
    flushOpenPaths()
    sender.reply(toOpenOrPrint: .success)
  }

  func applicationDidFinishLaunching(_ notification: Notification) {
    // Before anything reads the list: an install that has been running keeps its
    // servers under the old folder name.
    migrateLegacyStateDir()
    store = ServerStore(
      deps: SystemDeps(supervisor: supervisor),
      load: { readState() },
      save: { writeState($0) }
    )
    installMenu()
    buildWindow()
    // A click has to be delivered to this shell, and `UNUserNotificationCenter`
    // keeps only a weak delegate — the delegate is this AppDelegate, which the
    // process holds for its lifetime.
    UNUserNotificationCenter.current().delegate = self
    // A manual update (a drag from the DMG) never runs `ShellUpdater`, so the
    // notification daemon can keep an app record from the previous bundle. One
    // heal per version rebuilds it; every later launch on the same version is a
    // no-op.
    let healedVersion = UserDefaults.standard.string(forKey: NotificationRegistration.healedVersionKey)
    if NotificationRegistration.shouldHeal(installedVersion: Self.desktopInfo.shellVersion, lastHealed: healedVersion),
       NotificationRegistration.heal(installedBundle: Bundle.main.bundleURL) {
      UserDefaults.standard.set(Self.desktopInfo.shellVersion, forKey: NotificationRegistration.healedVersionKey)
    }
    terminator = TerminateCoordinator(supervisor: supervisor)
    // The window is up on a splash until the first probe answers; this is what
    // moves it to the server the user was last on.
    Task { await boot() }
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

  /**
   Quit is DEFERRED until the child servers are gone, rather than blocking.

   The previous shape was `applicationWillTerminate` + `DispatchSemaphore.wait`:
   a `Task` ran `supervisor.stopAll()` and signalled, while the MAIN THREAD sat
   in `wait`. It cannot work. `NSApplicationDelegate` methods are `@MainActor`,
   so the `Task` that signals is also main-actor-bound: after its first `await`
   it needs the main actor to resume, and the main thread is inside the wait
   that is waiting for it. The result is the reported beachball — the app is
   unresponsive for the whole 6s timeout, on EVERY quit, because the work it
   waits for can never start.

   `applicationShouldTerminate` + `.terminateLater` is AppKit's own answer to
   exactly this: return `later`, do the work off the main thread, then answer
   `reply(toApplicationShouldTerminate:)`. The window stays up for those
   milliseconds (a server measured at 57 ms), the UI thread keeps running, and
   the timeout is a real ceiling on a hung child rather than on ourselves.

   **The reply cannot go through the main actor, and that is what
   `TerminateCoordinator` fixes**: `_shouldTerminate` waits inside a nested event
   loop that does not drain the main dispatch queue, so `MainActor.run { reply }`
   never ran and the app became impossible to quit (see that type for the
   measurement). A quit that arrives while this is already running means "now".
   */
  func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
    // A quit that lands during launch has no servers to stop yet.
    guard let terminator else { return .terminateNow }
    return terminator.request(sender)
  }

  func applicationWillTerminate(_ notification: Notification) {
    // Deliberately empty of work: everything that must happen before the
    // process dies happens in `applicationShouldTerminate`, which AppKit waits
    // for. Reaching here with a child still alive means the 6s ceiling expired,
    // and the store's recorded pids are what the next launch adopts.
  }

  // ---------------------------------------------------------------- window

  private func buildWindow() {
    let rect = NSRect(x: 0, y: 0, width: 1280, height: 860)
    window = makeWindow(contentRect: rect)
    window.center()

    let configuration = WKWebViewConfiguration()
    let controller = WKUserContentController()
    controller.addUserScript(bootstrapScript(info: Self.desktopInfo))
    // Held: `WKUserContentController` keeps only a WEAK reference to a message
    // handler, so a temporary one is deallocated before the first command and
    // every call from the page then goes nowhere.
    bridgeHandler = BridgeHandler(host: self)
    if let bridgeHandler {
      controller.add(bridgeHandler, name: "kabmo")
    }
    // The upload control's `accept`, reported on a capture click. WebKit's
    // `runOpenPanel` names no element, so this is how the panel learns the
    // filter the page asked for; without it a single-file icon field and a
    // multi-file attach field would be offered the same panel.
    controller.addUserScript(
      WKUserScript(
        source: uploadAcceptScript,
        injectionTime: .atDocumentStart,
        forMainFrameOnly: false
      )
    )
    let uploadRelay = UploadAcceptRelay(store: uploadAccept)
    uploadRelayHandler = uploadRelay
    controller.add(uploadRelay, name: uploadAcceptMessageName)
    configuration.userContentController = controller
    // The page is a live console: it needs its own cookies per server, and a
    // non-persistent store would drop the login on every relaunch.
    configuration.websiteDataStore = .default()
    configuration.preferences.isElementFullscreenEnabled = true

    webView = DropWebView(frame: rect, configuration: configuration)
    // Set ONCE, from the build: the old row toggled this and reloaded the page
    // to make the change take effect, which threw away the live document. A
    // release build leaves it off, so the page is not exposed to Safari's
    // Develop menu.
    if #available(macOS 13.3, *) {
      webView.isInspectable = Self.devToolsEnabled
    }
    webView.autoresizingMask = [.width, .height]
    webView.navigationDelegate = self
    // A web view with no `uiDelegate` answers EVERY `<input type="file">` click
    // as Cancel — WebKit documents exactly that. Both the composer's attach
    // button and the project icon's upload were dead in the desktop window and
    // alive in a browser tab, which is why this went unnoticed.
    let panels = ShellUIDelegate(store: uploadAccept, window: window)
    shellUI = panels
    webView.uiDelegate = panels
    // Downloads. `WKNavigationResponsePolicy.download` without a delegate fails
    // with no destination, so the delegate is the half that makes the policy
    // mean anything; a finished file is REVEALED in Finder, which is the only
    // moment the shell can say the download happened.
    let downloads = ShellDownloads()
    downloads.onFinish = { file in
      NSWorkspace.shared.activateFileViewerSelecting([file])
    }
    downloads.onFailure = { [weak self] message in
      self?.reportDownloadFailure(message)
    }
    shellDownloads = downloads
    // The page draws the title bar, so it must reach the window's top edge.
    webView.setValue(false, forKey: "drawsBackground")

    // The progress half of the splash. Armed once, on the web view that outlives
    // every navigation — the state machine ignores an estimate after `done` or
    // `failed`, so a late one from the previous document costs nothing.
    progressObservation = webView.observe(\.estimatedProgress, options: [.new]) { [weak self] _, change in
      guard let self, let fraction = change.newValue else { return }
      self.applyLoading(self.loading.progressed(fraction: fraction))
    }

    // `isLoading` is true for the URL change of a real navigation and false
    // for a history API update (measured: the KVO for a navigation arrives
    // before `didStartProvisionalNavigation`, while a `replaceState` arrives
    // after `didFinish`). Updating only the latter keeps `shownURL` on the
    // document being shown rather than the destination being loaded.
    urlObservation = webView.observe(\.url, options: [.new]) { [weak self] _, _ in
      guard let self, !self.webView.isLoading, let url = self.webView.url else { return }
      self.shownURL = url.absoluteString
    }

    let container = NSView(frame: rect)
    container.autoresizingMask = [.width, .height]
    container.addSubview(webView)
    window.contentView = container

    // The drag probe: one selector, evaluated against the press location.
    window.dragRegionProbe = { [weak self] point in
      self?.pointIsDragRegion(point) ?? false
    }

    // Sized to the CONTAINER, not to `rect`: the window's frame is restored by
    // its autosave name before this runs, and `autoresizingMask` only follows a
    // parent whose bounds CHANGE — a splash added at the default rect stayed a
    // 1280x860 box in the bottom-left corner of a 2560x1335 window, in full
    // screen as much as in a window.
    splash = installSplash(
      in: container,
      state: loading,
      onRetry: { [weak self] in self?.retryLoad() },
      onOpenServerSettings: { [weak self] in self?.openServerSettings() }
    )
    // The palette the console reported on a PREVIOUS launch, so the splash is
    // already the right colour before anything loads. The web view is transparent
    // (`drawsBackground` is off), so this colour is also what shows through it.
    splash?.applyPalette(ShellPalette.parse(storePaletteWire()) ?? .shipped)

    window.delegate = self
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
  }

  /// Whether a press at `point` (CSS pixels, top-left origin) is a drag handle.
  ///
  /// Synchronous `evaluateJavaScript` is the only way this can answer inside
  /// `mouseDown` — an async round trip returns after AppKit has already decided.
  /// The cost is one blocking call per press in the header, which is the same
  /// work the platform does to hit-test a native toolbar.
  private func pointIsDragRegion(_ point: NSPoint) -> Bool {
    let selector = dragRegionSelector
      .replacingOccurrences(of: "%x", with: String(format: "%.1f", point.x))
      .replacingOccurrences(of: "%y", with: String(format: "%.1f", point.y))
    var result = false
    var finished = false
    webView.evaluateJavaScript(selector) { value, _ in
      result = (value as? Bool) ?? false
      finished = true
    }
    // A run loop turn is what lets the web process answer; without it the call
    // returns before the block runs and every press reads as "not a handle".
    let deadline = Date().addingTimeInterval(0.25)
    while !finished && Date() < deadline {
      RunLoop.current.run(mode: .default, before: Date().addingTimeInterval(0.005))
    }
    return result
  }

  // ---------------------------------------------------------------- boot

  /**
   The palette wire from the persisted state.

   Read synchronously and without the store's actor, because it is needed in
   `buildWindow` — before the first frame — and a store round trip is an `await`
   that would paint one white frame first. `readState()` is the same file the
   actor loads, so the two cannot disagree about what was written.
   */
  private func storePaletteWire() -> String? {
    readState()?.palette
  }

  private func boot() async {
    // Adopt what a previous run of THIS shell left behind before anything reads
    // the list, so the panel's Stop can reach it.
    for (id, pid) in await store.orphanedPids() {
      await supervisor.adopt(id: id, pid: pid)
    }
    let state = await store.snapshot()
    let url = state.activeUrl
      ?? state.detected.first?.url
      ?? state.entries.first(where: { $0.running })?.url
      ?? "http://127.0.0.1:3000"
    await MainActor.run {
      load(url)
    }
  }

  private func load(_ urlString: String) {
    guard let url = URL(string: urlString) else { return }
    pendingBootURL = urlString
    startLoad(url)
  }

  /// Begin a load with the splash up.
  ///
  /// The state is armed BEFORE `load`, because a cached document can call
  /// `didStartProvisionalNavigation` on the same tick: arming afterwards would let
  /// the first estimate of a real load be ignored as "already finished".
  private func startLoad(_ url: URL) {
    loads.beginLoad()
    applyLoading(.connecting)
    webView.load(URLRequest(url: url))
  }

  private func applyLoading(_ next: SplashState) {
    loading = next
    splash?.render(next)
  }

  // ---------------------------------------------------------------- navigation

  /// `NSWindowDelegate` is where full-screen transitions arrive; the window
  /// forwards them to its own inset correction.
  func windowDidEnterFullScreen(_ notification: Notification) {
    window.fullScreenStateChanged()
  }

  func windowDidExitFullScreen(_ notification: Notification) {
    window.fullScreenStateChanged()
  }

  /// Where a link goes, and the reason the shell needs to say.
  ///
  /// Without this every link replaced the console: `WKNavigationDelegate` was
  /// wired for the splash and nothing else. That is a trap for the update control
  /// the console draws (a desktop offer links the RELEASE PAGE, since every
  /// desktop artifact is per-architecture) and it was already wrong for the
  /// release notes, the social links and every citation in a chat.
  ///
  /// A same-origin MAIN-FRAME navigation stays; anything else there goes to the
  /// system browser, which is what a user expects from a link that leaves the
  /// app. A SUBFRAME stays unconditionally and a popup is left to
  /// `createWebViewWith` — see `NavigationPolicy.decide(from:to:frame:)` for the
  /// measured reason: the user browser panel is an `<iframe>`, and the origin
  /// test alone sent every URL typed into it to Safari.
  func webView(
    _ webView: WKWebView,
    decidePolicyFor navigationAction: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    // A link carrying `download` is a file, not a document: answer `.download`
    // so WebKit starts a transfer and hands it to the delegate below. Without
    // this the click navigated the window to a file the shell never saved.
    if navigationAction.shouldPerformDownload {
      decisionHandler(.download)
      return
    }

    let destination = navigationAction.request.url?.absoluteString
    // `webView.url` is the document being SHOWN at this point: the incoming one
    // has not committed yet, which is exactly the "where are we leaving from"
    // this decision needs.
    let frame = NavigationPolicy.frame(of: navigationAction)
    guard NavigationPolicy.decide(from: webView.url?.absoluteString, to: destination, frame: frame) == .external else {
      decisionHandler(.allow)
      return
    }

    if let destination, let url = URL(string: destination) {
      NSWorkspace.shared.open(url)
    }
    decisionHandler(.cancel)
  }

  /// A response the console cannot render — a download the page asked for.
  ///
  /// `Content-Disposition: attachment` is what marks it: the response's MIME
  /// type may be an image the web view COULD show, and answering `.allow` then
  /// displayed the file in place and saved nothing. This is the path a native
  /// shell's download machinery exists for, and the pairing QR is the first
  /// control in the console that takes it.
  func webView(
    _ webView: WKWebView,
    decidePolicyFor navigationResponse: WKNavigationResponse,
    decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
  ) {
    let disposition = (navigationResponse.response as? HTTPURLResponse)?
      .value(forHTTPHeaderField: "Content-Disposition")
    let save = !navigationResponse.canShowMIMEType || DownloadFile.isAttachment(disposition)
    decisionHandler(save ? .download : .allow)
  }

  /// A transfer started from a navigation ACTION (a link with `download`).
  ///
  /// Without a delegate the transfer has no destination and fails silently.
  func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
    download.delegate = shellDownloads
  }

  /// A transfer started from a response — the path the policy above selects.
  func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
    download.delegate = shellDownloads
  }

  func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
    loads.beginLoad()
    // Only `startLoad` and a RELOAD re-open the splash. A later in-app navigation
    // (the login submit is one) must NOT flash it: the state machine ignores
    // progress once it has finished, so a navigation after the console is up
    // costs nothing — while a FAILED main-frame load still surfaces its reason,
    // which is the blank-window case worth covering.
    //
    // The page's own Reload control is the exception, and it is what this check
    // exists for: `location.reload()` fetches the SAME address again, which from
    // the shell's side is a cold start in miniature — the console is replaced by
    // a blank document while the bundle is re-fetched, and leaving the splash
    // hidden there made the header's button look like it did nothing.
    if SplashState.isDocumentReload(
      started: webView.url?.absoluteString,
      shown: shownURL,
      phase: loading.phase
    ) {
      applyLoading(.connecting)
    }
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    // Latched HERE, not read from `webView.url` later: by the time the next
    // `didStartProvisionalNavigation` arrives the view already points at the
    // incoming document, so the comparison would match every navigation.
    shownURL = webView.url?.absoluteString
    // `pageZoom` belongs to the view and every navigation resets it, so the
    // host's remembered value is applied here — the first moment the new
    // document exists.
    restoreZoom()
    // A page can take the files the OS handed over only once it exists. The
    // launch batch was queued before the window was built, and a warm open can
    // land before the current navigation settles — both are drained here.
    pageReady = true
    flushOpenPaths()
    flushNotificationSession()
    // The splash is NOT closed here. `didFinish` also fires for a document whose
    // module script never executed — a stale build whose hashed chunk 404s, a
    // MIME mismatch, a crash before the first render — and hiding the splash
    // there is the blank white window this whole path exists to prevent.
    // `readPalette` asks the page whether its bundle ran and settles the splash
    // on the answer; the palette it returns is also what the next cold start
    // paints, so one round trip does both jobs.
    readPalette()
  }

  /**
   Hand the queued paths to the page.

   Called from `didFinish` (the first moment a page can answer) and from
   `openFiles` (a warm open while the console is already up). A no-op while the
   page has not loaded: the queue keeps them, and the next finish drains it.

   `evaluateJavaScript` and not the bridge: the page's handler is a plain
   function (`window.__kabmoOpenPaths`), and the answer carries nothing this
   side needs — the console reports its own refusals, which is the only place a
   sentence about a file can be read.
   */
  private func flushOpenPaths() {
    guard pageReady, !openedPaths.isEmpty else { return }
    let paths = openedPaths.take()
    guard !paths.isEmpty else { return }
    webView?.evaluateJavaScript(openPathsScript(paths), completionHandler: nil)
  }

  /**
   Open the session a notification tap named.

   The window comes forward and the id is queued until the page can take it: a
   click on a cold start lands before the console exists, exactly as a document
   launch does.
   */
  private func openNotificationSession(_ sessionId: String) {
    let id = sessionId.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !id.isEmpty else { return }
    NSApp.activate(ignoringOtherApps: true)
    window?.makeKeyAndOrderFront(nil)
    pendingNotificationSession = id
    flushNotificationSession()
  }

  private func flushNotificationSession() {
    guard pageReady, let sessionId = pendingNotificationSession else { return }
    pendingNotificationSession = nil
    webView?.evaluateJavaScript(NotificationWire.openSessionScript(sessionId), completionHandler: nil)
  }

  /**
   Ask the page which palette it is painting, keep the answer, and settle the
   splash on whether the page answered at all.

   The property is installed by `src/client/lib/native/palette.ts` before the
   first render, so it exists by the time a load finishes — and a page whose
   bundle never ran answers `null`. That is the readiness signal: a document
   that loaded but never booted must keep the splash with a reason, not hide it
   over a blank window. An older build answers `undefined`, the parse returns
   nil, and the stored palette is left exactly as it was rather than replaced
   with a colour no theme chose.

   The address is captured before the round trip: a navigation that replaced the
   document while the answer was in flight must not settle the new load's splash
   with the old document's verdict.
   */
  private func readPalette() {
    let probe = loads.probe()
    webView.evaluateJavaScript("window.__kabmoPalette ? window.__kabmoPalette() : null") { [weak self] value, _ in
      // A newer provisional load invalidates the probe; a same-document URL
      // update (`replaceState`) does not start one and must not discard it.
      guard let self, self.loads.isCurrent(probe) else { return }
      let wire = value as? String
      self.applyLoading(self.loading.pageSettled(alive: wire != nil))
      guard let wire, let next = ShellPalette.parse(wire) else { return }
      Task { await self.store?.setPalette(wire) }
      self.splash?.applyPalette(next)
    }
  }

  /**
   The web process was killed — most often by the OS under memory pressure.

   Without this the shell shows a WHITE, permanently dead page: the view is still
   there, the delegate is still installed, and no navigation is in flight, so
   nothing ever redraws. Measured with this build against a 3,544-message
   session: `kill -9` on `com.apple.WebKit.WebContent` left the window blank and
   every later interaction a no-op, and only quitting the app recovered it —
   the shell made one document request and never a second.

   The page is re-loaded rather than the view rebuilt: the console is a
   same-origin SPA whose state lives on the server, so a fresh document is the
   same console. The splash goes up first, because a reload of a large session is
   not instant and a blank frame is what this whole path exists to avoid. The
   ADDRESS is `WebProcessRecovery`'s decision (tested in `Tests/`); loading it is
   what actually works, because after a termination the view holds no document
   and `reload()` has nothing to reload.
   */
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    NSLog("[Kabmo] web content process terminated — reloading")
    loads.beginLoad()
    applyLoading(.connecting)
    guard let address = WebProcessRecovery.address(shown: shownURL, current: pendingBootURL),
          let url = URL(string: address)
    else { return }
    webView.load(URLRequest(url: url))
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    failSplash(error)
  }

  func webView(
    _ webView: WKWebView,
    didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error
  ) {
    failSplash(error)
  }

  /// A failed main-frame load keeps the splash with the reason.
  ///
  /// A cancelled load is not a failure: a redirect or a `location.replace`
  /// reports `NSURLErrorCancelled`, and surfacing that would cover a page that is
  /// loading fine.
  private func failSplash(_ error: Error) {
    if (error as NSError).code == NSURLErrorCancelled { return }
    let failure = SplashState.failure(for: error)
    applyLoading(loading.failedBecause(failure))
    // WebKit's own sentence is appended under ours: it names the address and the
    // system error, which is the detail a reader needs when our wording is the
    // generic case.
    splash?.setDetail(error.localizedDescription)
  }

  /**
   The splash's "Server settings": change the address the window loads.

   The console's own server control is a page, and the failure splash is exactly
   the moment that page does not exist — so the way back has to be native. The
   sheet offers the stored list as shortcuts and one address field; Connect runs
   `connectRemote`, which normalises, remembers and probes, and only then loads.

   A refusal (a bad address, or a server that does not answer) re-presents the
   sheet with what the user typed and the sentence that refused it: the alert has
   already closed when Connect is pressed, so there is nowhere else to show it.
   */
  private var settingsSheet: ServerSettingsSheet?
  /// The camera scanner, held for the life of its sheet: an `NSWindow` released
  /// while it is on screen is a crash, and the capture session must outlive the
  /// delegate callbacks.
  private var scannerSheet: QrScannerSheet?

  private func openServerSettings(error: String? = nil, address: String? = nil) {
    // One sheet at a time: a second press while the store is probing would stack
    // two sheets over a window that can only show one.
    guard window.attachedSheet == nil, settingsSheet == nil else { return }
    Task {
      let state = await store.snapshot()
      let form = ServerSettingsForm(state: state, address: address ?? pendingBootURL)
      await MainActor.run { self.presentServerSettings(form, error: error) }
    }
  }

  /// A pairing link, pasted or scanned: remember its origin, then load the link.
  ///
  /// The LINK is what gets loaded, not the origin: only the server's `/pair` page
  /// can redeem the code and set the device cookie, and that cookie is what makes
  /// the console open without a password.
  private func handlePairingLink(_ link: String) {
    guard let origin = PairingLink.origin(of: link) else {
      openServerSettings(
        error: "That is not a pairing link. Copy the https link from Settings → Connect on the server.",
        address: nil
      )
      return
    }
    Task {
      do {
        // Remember the origin first, so a failed redemption still leaves the
        // shell pointed at the right server.
        _ = try await store.connectRemote(origin)
        await MainActor.run { self.load(link) }
      } catch {
        await MainActor.run {
          self.openServerSettings(error: error.localizedDescription, address: origin)
        }
      }
    }
  }

  private func presentServerSettings(_ form: ServerSettingsForm, error: String?) {
    guard window.attachedSheet == nil, settingsSheet == nil else { return }
    let sheet = ServerSettingsSheet(form: form, error: error)
    sheet.onDismiss = { [weak self] in self?.settingsSheet = nil }
    sheet.onConnect = { [weak self] raw in
      guard let self else { return }
      Task {
        do {
          let url = try await self.store.connectRemote(raw)
          await MainActor.run { self.load(url) }
        } catch {
          await MainActor.run {
            self.openServerSettings(error: error.localizedDescription, address: raw)
          }
        }
      }
    }
    sheet.onPair = { [weak self] link in
      self?.handlePairingLink(link)
    }
    sheet.onScan = { [weak self] in
      guard let self else { return }
      // The scanner is a sheet over the SAME window, so the settings sheet has to
      // step aside first: AppKit allows one sheet at a time, and a second
      // `beginSheet` on a window that already has one is silently ignored.
      if let open = self.settingsSheet {
        self.settingsSheet = nil
        open.alert.window.sheetParent?.endSheet(open.alert.window)
      }
      let scanner = QrScannerSheet()
      self.scannerSheet = scanner
      scanner.onCode = { [weak self] code in
        guard let self else { return }
        self.scannerSheet = nil
        self.handlePairingLink(code)
      }
      scanner.onCancel = { [weak self] in
        guard let self else { return }
        self.scannerSheet = nil
        self.openServerSettings()
      }
      scanner.present(over: window)
    }
    sheet.onUpload = { [weak self] in
      guard let self else { return }
      let panel = NSOpenPanel()
      panel.title = "Choose a pairing code image"
      panel.allowsMultipleSelection = false
      panel.canChooseDirectories = false
      panel.allowedContentTypes = [.png, .jpeg, .webP, .bmp, .gif, .image]
      guard panel.runModal() == .OK, let url = panel.url else { return }
      guard let code = QrImageDecoder.decode(contentsOf: url) else {
        self.openServerSettings(
          error: "No QR code was found in that image. Try a sharper screenshot, or paste the link instead.",
          address: nil
        )
        return
      }
      self.handlePairingLink(code)
    }
    settingsSheet = sheet
    sheet.present(over: window)
  }

  /// Retry from the splash's own button.
  ///
  /// A failed load leaves the web view on WebKit's error page, which is not a
  /// document the console can recover from; reloading the saved address is the
  /// only retry that means anything.
  private func retryLoad() {
    guard let urlString = pendingBootURL, let url = URL(string: urlString) else {
      webView.reload()
      return
    }
    startLoad(url)
  }

  // ---------------------------------------------------------------- commands

  func handle(method: String, params: [String: Any]) async throws -> Any? {
    switch method {
    case "desktop_info":
      return [
        "platform": Self.desktopInfo.platform,
        "shellVersion": Self.desktopInfo.shellVersion,
        "arch": Self.desktopInfo.arch,
        "overlayTitlebar": Self.desktopInfo.overlayTitlebar,
        "trafficLightInset": Self.desktopInfo.trafficLightInset,
      ]

    /**
     The app-name row the page drew, so the native buttons can centre on it.

     The row is the page's to measure: the FLOATING chrome starts its app-name
     card one gutter in and one gutter down, while the flat bar starts at the
     window edge and clears the controls with padding. `right` is where the row's
     content begins, which is the edge that makes the two margins equal. Values
     are CSS pixels; they map 1:1 to window points (see `trafficLightSlot`).
     */
    case "titlebar_metrics":
      let top = (params["top"] as? NSNumber)?.doubleValue ?? 0
      let height = (params["height"] as? NSNumber)?.doubleValue ?? 0
      let right = (params["right"] as? NSNumber)?.doubleValue ?? 0
      window?.setTrafficLightSlot(top: top, height: height, right: right)
      return nil

    /**
     Install a newer build of this app, then restart into it.

     The console answers `url` and `version` from the release it read; everything
     else is this side's — the download, the verification and the bundle swap. A
     refusal is thrown with a SENTENCE (the bridge turns it into the reply the
     page shows), because "the update failed" tells a user nothing they can act
     on.

     The restart happens AFTER the reply: `BridgeHandler` awaits this method and
     only then evaluates the reply script, so terminating here would kill the
     answer and leave the console spinning over an update that worked.
     */
    case "update_apply":
      let url = params["url"] as? String ?? ""
      let version = params["version"] as? String ?? ""
      let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
      let installed = try await ShellUpdater().apply(
        url: url,
        version: version,
        installedBundle: Bundle.main.bundleURL,
        installedVersion: Self.desktopInfo.shellVersion,
        caches: caches
      )
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { Self.relaunchAndQuit() }
      return [
        "success": true,
        "version": installed.version,
        "message": "Kabmo \(installed.version) installed — restarting.",
        "relaunching": true,
      ]

    case "servers_state":
      return encode(await store.snapshot())

    /**
     The paths a drag onto the web view carried.

     The page cannot see them: a `WKWebView` gives a Finder drop BYTES and no
     path, and implements no `getAsFileSystemHandle`, so a file dropped on the
     editor had no way to become a tab. `DropWebView` reads the pasteboard
     before the DOM event and this answers what it recorded — ONCE, because a
     value that outlived its gesture would reopen the previous file on the next
     drop. `nil` is the honest answer for a drag that carried no path (an
     in-page drag, a promise-only drag) and the page treats it as "no help".
     */
    case "dropped_paths":
      guard let captured = webView?.dropPaths.take(),
            let data = try? JSONEncoder().encode(captured),
            let object = try? JSONSerialization.jsonObject(with: data)
      else { return nil }
      return object

    case "servers_add":
      try await store.addRemote(
        label: params["label"] as? String ?? "",
        url: params["url"] as? String ?? ""
      )
      return encode(await store.snapshot())

    case "servers_remove":
      let id = params["id"] as? String ?? ""
      await store.stop(id)
      try await store.remove(id)
      return encode(await store.snapshot())

    case "servers_activate":
      let id = params["id"] as? String ?? ""
      let url = try await store.activate(id)
      await MainActor.run { load(url) }
      return encode(await store.snapshot())

    case "servers_start":
      let port = (params["port"] as? NSNumber)?.intValue ?? freePort()
      let label = params["label"] as? String
      let started = try await store.start(port: port, label: label)
      await MainActor.run { load(started.url) }
      return encode(await store.snapshot())

    case "servers_stop":
      await store.stop(params["id"] as? String ?? "")
      return encode(await store.snapshot())

    /**
     Ask for notification permission.

     The answer is the state AFTER the system prompt, because that is what the
     settings toggle needs: answering `false` while the dialog is still up would
     make turning the setting on look broken.
     */
    case "notification_request":
      return ["granted": await ShellNotifications.request()]

    /**
     The current grant, without prompting.

     The page needs it before any event: a denied grant means the platform drops
     every banner AND its chime, so the console must keep its own cue and say
     that the system is blocking it. `canOpenSettings` is answered here rather
     than assumed, because the button that fixes a denial must not be drawn on a
     platform that has nowhere to send the user.
     */
    case "notification_state":
      return await ShellNotifications.state()

    /**
     Open the screen where this app's grant lives. A refusal is a sentence, not
     a silent no-op: the button that calls this exists to fix a denial.
     */
    case "notification_settings_open":
      guard ShellNotifications.openSettings() else {
        throw ServerError("Could not open the system notification settings.")
      }
      return nil

    /**
     Post one notification. A platform refusal is a thrown sentence, which the
     bridge turns into the reply the page shows.
     */
    case "notification_show":
      try await ShellNotifications.show(
        title: params["title"] as? String ?? "",
        body: params["body"] as? String ?? "",
        kind: params["kind"] as? String ?? "",
        tag: params["tag"] as? String ?? "",
        sessionId: params["sessionId"] as? String ?? "",
        sound: params["sound"] as? String ?? "",
        soundData: params["soundData"] as? String ?? ""
      )
      return nil

    default:
      throw ServerError("Unknown shell command: \(method)")
    }
  }

  func navigate(to url: String) {
    load(url)
  }

  /**
   Start the build that was just installed, and quit this one.

   Two ordering facts, and each was a bug waiting to happen:

   1. **The new instance starts AFTER this process is gone.** The managed server
      listens on a port, and starting the replacement while this app is still
      shutting its own children down would have the new window find the port
      taken — by the process it just replaced. So a detached shell waits for this
      pid to disappear and only then calls `open`.
   2. **The path is quoted for the shell.** A bundle can live in a directory with
      a space or a quote in it (`~/Applications/My Apps/Kabmo.app`), and an
      unquoted path is two arguments to `open`.
   */
  private static func relaunchAndQuit() {
    let bundle = Bundle.main.bundleURL
    let pid = ProcessInfo.processInfo.processIdentifier
    let quoted = "'" + bundle.path.replacingOccurrences(of: "'", with: "'\\''") + "'"
    let script = "while /bin/kill -0 \(pid) 2>/dev/null; do /bin/sleep 0.2; done; /usr/bin/open -n \(quoted)"

    let waiter = Process()
    waiter.executableURL = URL(fileURLWithPath: "/bin/sh")
    waiter.arguments = ["-c", script]
    // Its own process group, so it outlives this app: a child of a terminating
    // process is reparented anyway, but a group keeps the shell's own signals
    // away from the app while it is still up.
    try? waiter.run()

    NSApp.terminate(nil)
  }

  private func encode(_ state: ServersState) -> Any? {
    guard let data = try? JSONEncoder().encode(state),
          let object = try? JSONSerialization.jsonObject(with: data)
    else { return nil }
    return object
  }

  // ---------------------------------------------------------------- menu

  /**
   Install the menu bar.

   The table lives in `MenuBar.swift` (library target) so the suites install the
   SAME rows the app ships — the Edit menu shipped missing once because its
   builder was unreachable from a test, and this is the rest of that fix.

   Four of the menus are also handed to `NSApp`, and each has a reason: AppKit
   fills `servicesMenu` from the system's providers (and without it the submenu
   is absent), it adds the Help search field to `helpMenu`, it appends the window
   list to `windowsMenu`, and `mainMenu` is the bar itself.
   */
  private func installMenu() {
    let parts = MenuBar.parts(includeDevTools: Self.devToolsEnabled)
    NSApp.mainMenu = parts.main
    NSApp.servicesMenu = parts.services
    NSApp.helpMenu = parts.help
    NSApp.windowsMenu = parts.windows
  }

  /// Whether this build offers the Web Inspector. A release build must not:
  /// `isInspectable` hands the live page to Safari's Develop menu, which is a
  /// debugging affordance rather than a product surface.
  private static var devToolsEnabled: Bool {
    #if DEBUG
    return true
    #else
    return ProcessInfo.processInfo.environment["KABMO_DEVTOOLS"] == "1"
    #endif
  }

  // ------------------------------------------------------------------- App

  /**
   Settings › opens the console's OWN settings modal.

   There is no native panel to build: every settings screen is a page the client
   renders, so the menu row asks the page for it with the event both layouts
   already listen for (`omp:open-settings`). See `PageEvents.swift`.

   What this replaced appended `?settings=1` and loaded the URL again — a
   parameter NO client code reads. The row therefore did nothing visible while
   discarding the live document: a running turn, the composer draft and the
   timeline's scroll position all went with it.
   */
  @objc func openConsoleSettings(_ sender: Any?) {
    openSettings(in: webView)
  }

  /// The shell's own server list and pairing sheet. It was reachable only while
  /// the splash was up or after a failed connection, so a user who wanted to
  /// switch servers had to quit.
  @objc func changeServer(_ sender: Any?) {
    openServerSettings()
  }

  /// Check for Updates… asks the page, because the check and its verdict live in
  /// `useUpdates` on whichever sidebar is mounted. See `checkUpdatesScript`.
  @objc func checkForUpdates(_ sender: Any?) {
    requestUpdateCheck(in: webView)
  }

  // ------------------------------------------------------------------ File

  /// New Session is a page command: the console owns the routing state and the
  /// sidebar's rule for "the empty workspace" (`openEmptyWorkspace`).
  @objc func newSession(_ sender: Any?) {
    runCommand("workspace.newSession", in: webView)
  }

  /**
   Open… — the Finder panel for a document, which is the one entry point the
   shell could not otherwise offer: a `WKWebView` never sees a path a double-click
   carried, and `openFiles` only fires when the OS hands a file over.

   The panel is a SHEET, and the paths go through the same queue and the same
   script as an OS open, so a file picked here and a file double-clicked in
   Finder arrive identically (`OpenPaths.swift`).
   */
  @objc func openFile(_ sender: Any?) {
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = true
    panel.canChooseDirectories = false
    panel.canChooseFiles = true
    panel.beginSheetModal(for: window) { [weak self] response in
      guard let self, response == .OK else { return }
      self.openedPaths.add(panel.urls.map(\.path))
      self.flushOpenPaths()
    }
  }

  // ------------------------------------------------------------------ View

  /// One row for every page command. `representedObject` is the catalog id, so
  /// the table states the id once and the action stays a single function.
  @objc func runPageCommand(_ sender: Any?) {
    guard let item = sender as? NSMenuItem, let id = item.representedObject as? String else { return }
    runCommand(id, in: webView)
  }

  @objc func reloadPage(_ sender: Any?) {
    webView.reload()
  }

  /// The console in the user's browser — a second screen, and the surface a
  /// developer can attach real Web Inspector to.
  @objc func openInBrowser(_ sender: Any?) {
    guard let url = webView.url else { return }
    NSWorkspace.shared.open(url)
  }

  @objc func zoomActualSize(_ sender: Any?) { applyZoom(ZoomStore.defaultZoom) }
  @objc func zoomIn(_ sender: Any?) { applyZoom(ZoomStore.zoomedIn(webView.pageZoom)) }
  @objc func zoomOut(_ sender: Any?) { applyZoom(ZoomStore.zoomedOut(webView.pageZoom)) }

  /**
   Allow Web Inspector, as a CHECKMARK row rather than the old toggle.

   `isInspectable` is already set from the build at creation, so a row that
   toggled it would start by turning it OFF — and the old implementation forced a
   `reload()` to make the toggle take effect, which discarded the live document.
   The state is real (`validateMenuItem` draws it), the reload is gone.
   */
  @objc func toggleWebInspector(_ sender: Any?) {
    if #available(macOS 13.3, *) { webView.isInspectable.toggle() }
  }

  // ---------------------------------------------------------------- Window

  /// A diagnostic workbench is often parked beside the thing it diagnoses.
  @objc func keepOnTop(_ sender: Any?) {
    window.level = window.level == .floating ? .normal : .floating
  }

  // ------------------------------------------------------------------ Help

  @objc func openHelp(_ sender: Any?) {
    if let url = URL(string: "https://github.com/kabmo-labs/kabmo/wiki") {
      NSWorkspace.shared.open(url)
    }
  }

  @objc func reportIssue(_ sender: Any?) {
    if let url = URL(string: "https://github.com/kabmo-labs/kabmo/issues/new") {
      NSWorkspace.shared.open(url)
    }
  }

  // ------------------------------------------------------------------ zoom

  /// Set the page zoom and remember it for this host. `pageZoom` belongs to the
  /// view and is reset by navigation, so the stored value is what makes a press
  /// survive the next load.
  private func applyZoom(_ zoom: CGFloat) {
    let value = ZoomStore.clamp(zoom)
    webView.pageZoom = value
    if let host = ZoomStore.host(of: webView.url?.absoluteString) {
      UserDefaults.standard.set(Double(value), forKey: ZoomStore.key(forHost: host))
    }
  }

  /// Applied on every `didFinish`: the previous document's zoom is gone by then.
  private func restoreZoom() {
    guard let host = ZoomStore.host(of: webView.url?.absoluteString),
          let stored = UserDefaults.standard.object(forKey: ZoomStore.key(forHost: host)) as? Double else {
      webView.pageZoom = ZoomStore.defaultZoom
      return
    }
    webView.pageZoom = ZoomStore.clamp(CGFloat(stored))
  }
}

/**
 What the menu system asks before it draws a row.

 Two rows are STATE, not commands: the full-screen row names the transition it
 will perform, and Keep on Top carries the window's level as a checkmark. The
 page-command rows are enabled only once a document can answer — a row pressed
 during the splash would call a property nothing has installed yet.

 Everything else answers `true`: these rows are the app's own actions, and a
 refusal here is what once made a built, correctly-chorded Edit menu look dead.
 */
extension AppDelegate {
  func validateMenuItem(_ item: NSMenuItem) -> Bool {
    if item.action == #selector(NSWindow.toggleFullScreen(_:)) {
      item.title = window?.styleMask.contains(.fullScreen) == true ? "Exit Full Screen" : "Enter Full Screen"
      return true
    }
    if item.action == #selector(ShellMenuActions.keepOnTop(_:)) {
      item.state = window?.level == .floating ? .on : .off
      return true
    }
    if item.action == #selector(ShellMenuActions.runPageCommand(_:)) {
      return pageReady
    }
    if item.action == #selector(ShellMenuActions.toggleWebInspector(_:)) {
      if #available(macOS 13.3, *) {
        item.state = webView?.isInspectable == true ? .on : .off
      }
      return true
    }
    return true
  }
}

/// The injected side effects: the real probe, the real records, the real spawn.
struct SystemDeps: ServerDeps {
  let supervisor: Supervisor

  func probe(_ url: String) async -> Health? {
    await probeHealth(url)
  }

  func detect() async -> [ServerEntry] {
    await detectLocalServers()
  }

  func start(port: Int) async throws -> (id: String, url: String, pid: Int32?) {
    do {
      let managed = try await supervisor.start(port: port)
      return (managed.id, managed.url, managed.pid)
    } catch let already as AlreadyServed {
      // Something else serves the port. Reported with NO pid, which is what keeps
      // the panel from offering Stop for a process this shell did not spawn.
      return (already.id, already.url, nil)
    }
  }

  func stop(_ id: String) async {
    await supervisor.stop(id)
  }
}

/**
 A notification the user CLICKED.

 The tap lands on the session the banner was about: the id rides `userInfo` from
 `ShellNotifications.show`, and `openNotificationSession` brings the window
 forward and drains it into the page (queued until the console exists, because a
 cold start has no page yet).
 */
extension AppDelegate: UNUserNotificationCenterDelegate {
  /**
   Present the banner even when Kabmo is the frontmost app.

   The console sends a notification for every enabled event whether or not the
   window has focus, so the platform default (suppress for the active app)
   would swallow exactly the case the user asked to be told about. `.list`
   keeps it in Notification Centre after the banner retracts.
   */
  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    completionHandler([.banner, .list, .sound])
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    let session = response.notification.request.content.userInfo["sessionId"] as? String
    DispatchQueue.main.async { [weak self] in
      guard let session, !session.isEmpty else { return }
      self?.openNotificationSession(session)
    }
    completionHandler()
  }
}
