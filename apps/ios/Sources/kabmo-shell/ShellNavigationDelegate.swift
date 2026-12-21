#if canImport(UIKit)
import UIKit
import WebKit
import KabmoShell

/// Navigation policy: stay inside the server, hand everything else to the system.
///
/// Two behaviours here are not optional for Kabmo, and both fail silently with the
/// default handling:
///
/// - **`window.open` / `target="_blank"`.** The provider login dialog opens its
///   OAuth page that way (`window.open(frame.launchUrl, '_blank')`), and the
///   release-notes and social links in Settings do too. Without a
///   `WKUIDelegate` implementation those clicks do nothing.
/// - **External links.** A wiki page or a chat citation pointing at another site
///   must leave the shell, not replace Kabmo inside it — replacing it would put the
///   user in a page with no way back except a gesture that no longer exists.
///
/// The decisions are `LoadingState`'s (a reload is a reload) and `ShellUpdate`'s
/// (an IPA is not a download this platform can use); this class is the wiring.
final class ShellNavigationDelegate: NSObject, WKNavigationDelegate, WKUIDelegate {

  /// The address the web view is showing, latched by `didFinish`.
  ///
  /// `webView.url` is the document being LOADED, not the one on screen, so it
  /// cannot answer "was this the same page?" — that answer has to be recorded when
  /// a load completes, before the next one starts.
  private var shownURL: String?
  /// Same-document `webView.url` updates (`pushState`/`replaceState`), so
  /// `shownURL` stays the address of the document actually on screen.
  ///
  /// `didFinish` can latch the pre-history address: the module script's
  /// `replaceState` runs before the load event, but the view's URL propagates
  /// one turn later. Without this the console's own Reload compared its
  /// current address against the stale latch and never re-showed the overlay.
  private var urlObservation: NSKeyValueObservation?

  /// The saved server origin, for the "is this ours" test.
  var serverURL: String?

  /// This build's version, for the IPA refusal's wording.
  var installedVersion: String = "0"

  /// The download policy. Held here because the decision arrives in this delegate and
  /// the transfer itself is a `WKDownload` this class has to hand over.
  var downloads: ShellDownloads?

  /// Observe same-document URL updates on `webView`; `isLoading` is true for a
  /// real navigation and false for a history API update.
  func attach(to webView: WKWebView) {
    urlObservation = webView.observe(\.url, options: [.new]) { [weak self] webView, _ in
      guard let self, !webView.isLoading, let url = webView.url else { return }
      self.shownURL = url.absoluteString
    }
  }

  var onLoadStarted: ((String?, String?) -> Void)?
  var onLoadFinished: (() -> Void)?
  /// The reason, and the engine's own sentence for it.
  var onLoadFailed: ((LoadingState.Failure, String) -> Void)?
  var onCertificateProblem: ((String) -> Void)?
  var onOpenExternally: ((URL) -> Void)?

  // MARK: - WKNavigationDelegate

  func webView(
    _ webView: WKWebView,
    decidePolicyFor navigationAction: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    guard let url = navigationAction.request.url else {
      decisionHandler(.cancel)
      return
    }

    // The table is `ShellNavigation`'s (pure, tested on a Mac). The frame is the
    // FIRST question it asks, because a SUBFRAME is not a departure: the console
    // embeds the user's own browser as an `<iframe>`
    // (`components/workspace/user-browser-panel/`), and an origin test alone sent
    // every page typed there to Safari. `targetFrame == nil` is a popup, which
    // `createWebViewWith` below opens — cancelling it here as well would open it
    // twice.
    let frame: ShellNavigation.Frame = navigationAction.targetFrame.map {
      $0.isMainFrame ? .main : .subframe
    } ?? .newWindow

    let decision = ShellNavigation.decide(
      to: url.absoluteString,
      server: serverURL,
      frame: frame,
      scheme: url.scheme
    )
    guard decision == .external else {
      // A link carrying `download` is a file, not a document. Returning `.allow`
      // here let WebKit display it instead — the pairing dialog's Download did
      // nothing, or replaced the console with the image it was supposed to save.
      decisionHandler(navigationAction.shouldPerformDownload ? .download : .allow)
      return
    }

    // An oauth callback may come back on a different origin, and a `mailto:` has no
    // page at all: both leave for the system.
    onOpenExternally?(url)
    decisionHandler(.cancel)
  }

  func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
    // Reported, not decided: whether this is a reload is the state machine's call,
    // and it needs the phase.
    onLoadStarted?(webView.url?.absoluteString, shownURL)
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    // Latched HERE, not read from `webView.url` later: by the time the next
    // `didStartProvisionalNavigation` arrives the view already points at the
    // incoming document, so the comparison would match every navigation.
    shownURL = webView.url?.absoluteString
    onLoadFinished?()
  }

  /**
   The web process was killed — usually by the OS under memory pressure.

   Without this the shell shows a WHITE, dead page: the view is still there and
   no navigation is in flight, so nothing ever redraws. Measured with the macOS
   shell (same engine, same delegate contract): `kill -9` on
   `com.apple.WebKit.WebContent` left the window blank for good and the shell
   never issued a second document request. The iOS shell had no handler either.

   The page is re-loaded rather than the view rebuilt: the console is a
   same-origin SPA whose state is the server's, so a fresh document is the same
   console. `onLoadStarted` runs first so the overlay is already up — a reload of
   a large session is not instant, and a blank frame is what the overlay exists to
   avoid. The ADDRESS is `WebProcessRecovery`'s decision (tested in `Tests/`);
   loading it is what works, because after a termination the view holds no
   document and `reload()` has nothing to reload.
   */
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    guard let address = WebProcessRecovery.address(
      shown: shownURL,
      current: webView.url?.absoluteString
    ), let url = URL(string: address) else { return }
    onLoadStarted?(address, shownURL)
    webView.load(URLRequest(url: url))
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    report(error)
  }

  func webView(
    _ webView: WKWebView,
    didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error
  ) {
    report(error)
  }

  /// A failed load keeps the overlay up with a reason, and the main-frame test is
  /// what makes it usable: a page that loads but cannot reach one of its assets
  /// (a favicon, a CDN font) reports an error here too, and treating that as a
  /// failed page would cover a console that already works.
  ///
  /// `WKWebView` reports asset failures through `didFailProvisionalNavigation`
  /// only for the main frame — subresource failures never reach the navigation
  /// delegate — so the distinction is structural rather than a check here. What
  /// this DOES filter is a cancelled load, which is what a redirect or a
  /// `location.replace` reports and is not a failure.
  private func report(_ error: Error) {
    let code = (error as NSError).code
    if code == NSURLErrorCancelled { return }
    onLoadFailed?(LoadingState.failure(for: URLError.Code(rawValue: code)), error.localizedDescription)
  }

  /// Authentication challenges, including an untrusted certificate.
  ///
  /// The default handling already cancels an untrusted certificate, but silently —
  /// the user sees a blank page. This reports it by name instead, which is the
  /// documented workaround for `--tls`'s self-signed certificate.
  func webView(
    _ webView: WKWebView,
    didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust else {
      completionHandler(.performDefaultHandling, nil)
      return
    }

    let host = challenge.protectionSpace.host
    let detail = "The certificate presented by \(host) was not issued by a trusted authority "
      + "(Kabmo's --tls mode is self-signed)."
    completionHandler(.cancelAuthenticationChallenge, nil)
    onCertificateProblem?(detail)
  }

  // MARK: - WKUIDelegate

  /// `window.open(url, '_blank')`.
  ///
  /// The URL opens in the system browser rather than a second web view: an OAuth
  /// flow ends on the provider's site, and the flow's own redirect is what brings
  /// the user back. Returning nil is required — there is no window to give.
  func webView(
    _ webView: WKWebView,
    createWebViewWith configuration: WKWebViewConfiguration,
    for navigationAction: WKNavigationAction,
    windowFeatures: WKWindowFeatures
  ) -> WKWebView? {
    if let url = navigationAction.request.url {
      onOpenExternally?(url)
    }
    return nil
  }

  /// The composer's 📎 attach button.
  ///
  /// Handled by the view controller, because only a presented
  /// `UIDocumentPickerViewController` can answer it — and on iOS the picker's
  /// completion is a closure, not a callback on the delegate.
  func webView(
    _ webView: WKWebView,
    runJavaScriptAlertPanelWithMessage message: String,
    initiatedByFrame frame: WKFrameInfo,
    completionHandler: @escaping () -> Void
  ) {
    // Kabmo draws its own dialogs; a page-level `alert()` only reaches here from a
    // plugin or a stray `console`-adjacent call, and swallowing it would leave the
    // page waiting forever.
    completionHandler()
  }

  // MARK: - Downloads

  /// A response the web view cannot render — the editor's Download button.
  ///
  /// `ShellDownloads` owns the three outcomes: an IPA is refused (iOS cannot install
  /// it), a navigable type is allowed, and anything else becomes a `WKDownload` so the
  /// request carries the session cookie. Handing the URL to Safari instead would fetch
  /// the LOGIN PAGE, which reads as a corrupt file.
  func webView(
    _ webView: WKWebView,
    decidePolicyFor navigationResponse: WKNavigationResponse,
    decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
  ) {
    guard let downloads else {
      decisionHandler(.allow)
      return
    }
    decisionHandler(downloads.policy(for: navigationResponse, installedVersion: installedVersion))
  }

  /// A download started from a navigation ACTION (a link with `download`, or a form
  /// post) rather than from a response the web view could not render.
  func webView(
    _ webView: WKWebView,
    navigationAction: WKNavigationAction,
    didBecome download: WKDownload
  ) {
    download.delegate = downloads
  }

  /// A download started from a response — the path `decidePolicyFor` returns
  /// `.download` for. Without this the transfer has no delegate and its destination is
  /// never chosen, so it fails silently.
  func webView(
    _ webView: WKWebView,
    navigationResponse: WKNavigationResponse,
    didBecome download: WKDownload
  ) {
    download.delegate = downloads
  }

  // MARK: - Capture permission

  /// `getUserMedia` from the page.
  ///
  /// Without this delegate method WebKit refuses every capture request, which is
  /// why composer dictation did nothing on iOS even once the origin became a
  /// secure context, and why the pairing camera could not open. The microphone
  /// and the camera are both granted now; a request for both is granted as one.
  ///
  /// The page still needs a SECURE ORIGIN for `getUserMedia` to exist at all —
  /// over `http://192.168.x.x` the API is undefined and this callback is never
  /// reached. That is the platform's rule, not this shell's.
  ///
  /// The prompts themselves are the system's — `NSMicrophoneUsageDescription` and
  /// `NSCameraUsageDescription` in `Info.plist` are what they show, and a missing
  /// key is a crash rather than a refusal, so the three must ship together.
  func webView(
    _ webView: WKWebView,
    requestMediaCapturePermissionFor origin: WKSecurityOrigin,
    initiatedByFrame frame: WKFrameInfo,
    type: WKMediaCaptureType,
    decisionHandler: @escaping (WKPermissionDecision) -> Void
  ) {
    switch type {
    case .microphone, .camera, .cameraAndMicrophone:
      decisionHandler(.grant)
    @unknown default:
      // A capture type newer than this build knows about is refused rather than
      // guessed at: granting a capability nobody has reviewed is the wrong
      // default for a permission prompt.
      decisionHandler(.deny)
    }
  }
}
#endif
