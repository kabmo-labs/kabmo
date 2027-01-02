# Kabmo desktop shell (Windows, native)

A window around a Kabmo console, for Windows. The app is called **Kabmo** — the
executable, the Start-menu entry and the taskbar all read `Kabmo`, the same name
the macOS shell ships (`Kabmo.app`). Its project is `KabmoDesktop.App` and its
library `KabmoDesktop`; a project name is a build-time fact, and the assembly
name is what a user sees.
which server the window is on, starts and stops a LOCAL one, and owns the window
chrome. Every product surface is the server's own page — the client is
same-origin relative, so a WebView2 on the real `http://host:port` URL runs it
unmodified.

.NET 8 + WPF + WebView2. It is the **port of `apps/macos`** (the macOS
shell), not a second design: the same server list, the same ownership rule, the
same bridge contract and the same launch behaviour, so the client cannot tell
which shell it is talking to and nothing above `src/client/lib/desktop/` had to
fork. `apps/linux` (Rust + GTK 3 + WebKitGTK 4.1) is the third port and makes
the same call, with two platform-forced differences: the page reports the drag
(its `run_javascript` is asynchronous, so a press cannot be classified in GTK's
handler), and the window geometry is a file because GTK has no
`setFrameAutosaveName`.

## Why WPF and not WinForms

One reason, and it decides the rest: `WindowChrome` gives a borderless window the
edge/corner resize border and the **correct maximised geometry**. A bare
`WindowStyle = None` window on WinForms or WPF covers the taskbar and cannot be
dragged down from maximised, and every hand-written fix for that is a
`WM_GETMINMAXINFO` handler per DPI. WPF's `WindowChrome` already answers it.

| | this shell | macOS shell | Electron |
|---|---|---|---|
| runtime in the bundle | none (system WebView2) | none (system WebKit) | 251 MB Chromium |
| chrome | `WindowChrome` (resize + snap) | `NSWindow` subclass | CSS `-webkit-app-region` |
| drag region | **`app-region: drag`** (WebView2 non-client regions) | selector hit test in `sendEvent` | CSS |
| file drop gives a **path** | yes (`e.Data` → `FileDrop`) | yes — the shell reads the pasteboard; the page gets bytes only | yes |
| language | C# | Swift | JavaScript |

## Two servers, one window

- **Mode A — local.** The shell spawns `kabmo serve --foreground --port <p>` in a
  **job object** of its own, then waits for `/api/health` — the CLI's own
  readiness rule, never a parsed log line. Stop terminates the job, so the PTY
  shells and plugin children go with it.
- **Mode B — remote.** A URL the user adds. Nothing is spawned.

Both appear in one list, beside the servers **found on this machine**: a
`kabmo serve` in a terminal, `bun run dev` or a login entry writes
`%USERPROFILE%\.kabmo\run\<port>.json` from the process that owns the port, so it
is discovered on every read rather than stored. Those can be connected to but
**not** stopped — this window did not start them.

**The data directory is never overridden.** The managed server inherits the
environment, so its database stays where `kabmo serve` puts it and
`kabmo status` keeps seeing the instance the window is on. The shell's own list
lives at `%APPDATA%\Kabmo\servers.json`, beside the webview's own user data
folder (`%LOCALAPPDATA%\Kabmo\webview`) — one folder name per install, the
app's.

### Ownership is a recorded pid, not a guess

`spawned` in that JSON maps `local:<port>` → the pid **this shell** spawned. It is
the only thing that makes a row `owned`, and the only thing a later launch may
adopt. A force-quit (SIGKILL-equivalent, a crash, a logout) never runs the
window's cleanup, so its children keep serving — the next launch adopts exactly
its own orphans from that map. A server started by hand answers on a port and
appears in the same records, and is deliberately never adopted: measured in the
macOS shell, the panel labelled a `bun run src/server/index.ts` as owned after the
first boot adopted every answering server.

## The window bar

`WindowStyle = None` + `WindowChrome { CaptionHeight = 0, UseAeroCaptionButtons =
false, ResizeBorderThickness = 6 }`: the page owns the top 40px and the shell
INTENDS Windows to own the edges.

**It does not, and that is a known defect rather than a design.** `WindowChrome`
answers `WM_NCHITTEST` for the parent window, but the WebView2 is a child HWND
covering the whole client area, so the mouse never reaches the parent's hit test
— the page gets the `mousedown` instead. The consequence is that **every** edge
and corner of this shell is un-resizable, not only the diagonals, and the
`ResizeBorderThickness = 6` above reserves a band nothing can grab. Measured
against the platform's own tracker: `MicrosoftEdge/WebView2Feedback#4538` reports
exactly this shape (a full-window WebView2 under `WindowChrome` cannot be resized,
and a `Margin` around the control is the only thing that makes the border live
again) and was closed as a tracked feature request, folded into `#2243`, which
asks for `app-region` to grow a resize meaning and is still open. `#2243` also
confirms `app-region: drag` is the only non-client behaviour WebView2 exposes —
so the drag works and the resize does not.

The fix is the one Gantry documents for the same platform (its `ResizeFrame`): the
PAGE renders eight thin fixed-position edge/corner strips with the right cursors
and calls a new `window_resize` bridge command, and the shell posts
`WM_NCLBUTTONDOWN` with the matching `HT*` code after `ReleaseCapture`, letting
Windows run its own interactive resize. It is NOT done here because it is a
product change to the shared client (a strip per edge on every layout) and this
shell cannot be run on the machine that would write it — a macOS host can only
compile it. Recorded so the next reader does not assume the border works.

- The header carries **`data-drag-region`** and `app-region: drag`, which WebView2
  turns into `HTCAPTION` once `IsNonClientRegionSupportEnabled` is on — so the
  system menu, double-click-to-maximise and the drag all come from the platform.
  The client's `titlebar-drag-region` class already declares the property; it is
  the same one the installed PWA uses for its Window Controls Overlay.
- **`WebView2`, not `WebView2CompositionControl`.** The composition control would
  compose with WPF and remove the airspace workaround (the splash hides the
  webview instead of layering over it), but it does **not** support non-client
  regions — `app-region: drag` is ignored there and the window becomes
  unmovable by its own header, which is the exact failure the macOS shell was
  rewritten to fix.
- **The three caption buttons are drawn by the PAGE** (`WindowControls`), because
  a WebView2 is an HWND and no WPF element can be painted on top of it. The
  shell says so with `windowControls: true` in its identity, and the shared
  control cluster renders them on BOTH layouts — a window can be narrower than
  the app's 768px layout breakpoint (this shell allows 720px), and the phone
  layout used to draw no caption buttons at all, leaving a narrowed window with
  no way to close, minimise or maximise it. **Snap Layouts is the one thing a
  page-drawn maximise button cannot offer** — that is a real loss against the
  native bar, and it is stated here rather than hidden.
- The shell reports **no** left inset (`trafficLightInset` is macOS-only), so the
  navbar's padding is its own. Charging macOS's 76px to this platform is the bug
  `src/shared/lib/desktop/titlebar.test.ts` pins.


## The launch splash

From the moment the window opens until the console paints, the shell draws the same
four things the Android, iOS and macOS shells draw: the **wordmark**, a **progress
bar**, one sentence, and — on a failure — **Retry** and **Server settings**.

It is a sibling of the webview, never a view inside the page: the page cannot report
its own readiness, and a page-drawn splash would vanish exactly when the page fails
to load.

- **The wordmark is the artwork `README.md` embeds.** `Wordmark.cs` is GENERATED from
  `public/kabmo-wordmark.svg` by `scripts/shell-wordmark.mjs`; the rules suite
  re-derives every number from that file and asserts each path is the SVG's own, so a
  drifted copy fails a test instead of drawing a different logo.
- **The bar SWEEPS, and that is a platform fact rather than a choice.** WebView2
  exposes no progress estimate at all — `NavigationStarting`, `ContentLoading`,
  `DOMContentLoaded` and `NavigationCompleted` are the whole lifecycle — so a
  percentage would have to be invented, and a bar that fills on a timer lies about a
  slow server. The indeterminate bar is the same promise the other shells make before
  their first estimate.
- **A reload from the console's own header shows the splash again**, and here it is
  read from `CoreWebView2NavigationKind.Reload` rather than by comparing addresses —
  the flag the macOS and iOS delegates do not have.
- **A failed main-frame load keeps the splash up** with our sentence plus WebView2's
  own (`WebErrorStatus` names the failure kind), and the two actions.
- **The actions are drawn from the palette, not WPF's default template.** A plain
  `Button` still paints Aero2's grey plate and ignores `CornerRadius`, so
  `ShellButton` replaces the template with a `Border` carrying the palette's inks —
  the same filled/outlined pair the Android and iOS overlays draw, at their metrics.
- **Server settings is a native dialog**, because the console's own server control is
  a page and a failed load has none. `ServerSettingsForm` holds the rules (prefill,
  remembered rows, `ServerAddress.Normalise`), `ServerSettingsDialog` draws them, and
  Connect runs `ServerStore.ConnectRemoteAsync` — a refusal re-presents the dialog
  with the sentence and the typed address.
- **The webview is HIDDEN, not covered.** A WebView2 is a child HWND and WPF cannot
  paint over one, which is why `RenderSplash` toggles the webview's visibility rather
  than raising a `Panel.ZIndex`.

`SplashState` (the phases, the rules, the reload test, the sentences) lives in the
`net8.0` library, so the rules suite runs it on any machine that can build the
project.

## The bridge

The shell injects a user script at document start:

```js
window.__kabmoDesktop = { platform, shellVersion, overlayTitlebar, windowControls }
window.__kabmoCall(method, params) → Promise   // posts over chrome.webview
window.__kabmoReply(id, ok, payload)           // what the shell evaluates back
```

Commands: `desktop_info`, `servers_state`, `servers_add`, `servers_remove`,
`servers_activate`, `servers_start`, `servers_stop`, `notification_request`,
`notification_show` (a notification-area banner; clicking it opens that
session), plus the window verbs
`window_minimize`, `window_maximize`, `window_close`. There is no capability file
and no per-origin allowance: the shell owns the webview, so the page cannot be
anything but one this window chose to load.

`notification_state` and `notification_settings_open` are deliberately **not**
answered here: an unpackaged WPF/WebView2 app has no API that reads its own
notification grant, so the console keeps `unknown` — no "the system is blocking
us" dialog. The banner carries the selected sound: `Shell_NotifyIcon` is called with `NIIF_NOSOUND` (the platform tone is suppressed) and `PlaySound` plays the embedded preset named by `sound`, or a base64 WAV uploaded to `%TEMP%`, with `kind` as the fallback. Only macOS and iOS can answer the
grant question.

The transport is the **same contract the macOS shell installs** over
`WKScriptMessageHandler`, so `src/client/lib/shell/transport.ts` is shared
verbatim.

## Memory while minimised

The console is one WebView2 holding a long transcript, a code editor and up to
eight terminal buffers, so its renderer is the largest thing the shell owns. Measured
on the WebKit builds of this same page: 817 MB of physical footprint for one long
session, of which the JS heap was 12.6 MB — the rest is the render tree and
graphics layers, which no page-level collection can return.

`CoreWebView2.MemoryUsageTargetLevel` is the lever for exactly that case, and the
shell sets it from `MemoryPolicy` (`src/KabmoDesktop/MemoryPolicy.cs`):

| window | target |
|---|---|
| visible, not minimised | `Normal` |
| minimised, or hidden | `Low` |

Both conditions are checked because WPF reports them separately: a window
minimised to the taskbar keeps `IsVisible == true`, and one hidden with `Hide()`
keeps `WindowState == Normal`. `Low` asks the engine to shed what it can while the
page keeps running — which is why this is used instead of `TrySuspendAsync`, that
being for a webview with nothing to keep alive. A runtime too old for the property
throws, and the shell keeps working without it.

## Build

```bash
# any machine with the .NET 8 SDK — including macOS and Linux
scripts/check.sh                  # compile every project + run the rules suite
scripts/check.sh --build          # compile only

# Windows
dotnet build KabmoDesktop.sln
dotnet run --project src/KabmoDesktop.App        # → Kabmo.exe
powershell -File scripts/build-app.ps1            # → build/Kabmo/Kabmo.exe
powershell -File scripts/build-app.ps1 -ServerPath <path-to-compiled-server.exe>
```

`EnableWindowsTargeting` is what makes the cross-platform compile possible: the
window's own targets cannot RUN off-Windows (WebView2 is an OS component), but
they compile, which is the gate worth having on a machine that is not Windows.

`src/KabmoDesktop` is `net8.0` with no Win32 at all — that is what lets the rules
suite run anywhere, and it is the same split the macOS shell makes between its
library and its executable.

## Release

The version lives in `version.properties` — the ONE place it is declared. The
`shells` job of `.github/workflows/release.yml` bumps it from the Conventional
Commits touching `apps/windows` (a `fix` is a patch, a `feat` a minor), and
`publish-windows.yml` builds the ZIP and attaches it to the app's release. The bump
is staged first and reaches `main` only after the Windows build and the four other
shell builds pass (`shell-commit`), so a build failure cannot leave a bumped version
behind for an artifact that was never produced.

```bash
node release/windows-version.mjs      # the declared version
node release/release-shells.mjs --only windows   # bump it, when the shell changed (CI does all five)
```

The csproj reads that file itself (`ReadShellVersion`), so the assembly's
`Version` — which the shell reports to the page as `shellVersion` — and the asset
name cannot disagree. A literal version in the project file is a second source,
and `release/windows.test.js` fails on it.

There is deliberately **no download offer in the console and no User-Agent
token**, unlike the Android and iOS shells: those are downloaded from the console,
so the server reads their published version on every request. A desktop app is
installed by hand from the release page, so a token would be a channel with no
reader. `apps/macos` makes the same call.

## The installer

`build-app.ps1` and `publish-windows.yml` produce
`Kabmo-<version>-win-<arch>-setup.exe` from `installer/kabmo.iss` (Inno Setup 6,
preinstalled on both Windows images).

Two installers ship per release, because the shell is published for two
architectures and each is built natively on the runner that IS that architecture
(`x64` on `windows-latest`, `arm64` on `windows-11-arm`). The architecture travels
as `/DAppArch` on the `ISCC` command line and decides two things at once — the
file's name and its `ArchitecturesAllowed` gate (`x64os` / `arm64`), so the Arm64
installer refuses an x64 machine and the x64 one refuses Arm64. That refusal
matters: an Arm64 publish installed on x64 Windows succeeds and then opens a window
that never paints, with nothing on screen to explain it.

What makes it an installer rather than a renamed archive, and each of these is
asserted by `release/windows.test.js`:

- **an uninstaller and an Add/remove-programs entry**, so "how do I remove it"
  has an answer;
- **a Start-menu entry** (and an optional desktop shortcut);
- **a stable `AppId`**, so a second release UPGRADES the install instead of
  placing a second copy beside it with two entries and two uninstallers;
- **`PrivilegesRequired=lowest`** — the app writes only to `%APPDATA%\Kabmo` and
  `%LOCALAPPDATA%\Kabmo\webview`, so the ordinary install shows no UAC prompt.
  A user who wants a machine-wide install can say so (`/ALLUSERS`);
- **a WebView2 check before anything is copied**, naming the runtime and where to
  get it — a missing runtime is why the window would paint nothing, and saying so
  up front beats a blank window later;
- **`MinVersion=10.0.17763`**, the floor the Evergreen Runtime needs.

The version is passed to the compiler as `/DAppVersion=<v>` from
`version.properties`, never written into the `.iss`, and the workflow re-reads it
off the built file's own `ProductVersion` before uploading.

### Documents: "Open with" and a double-click

Kabmo appears in Explorer's **Open with** menu for the types its editor can draw
(PDF, DOCX, XLSX/XLSM, markdown, CSV/TSV, SVG, images, plain text, JSON), and a
double-clicked document opens a tab in the console.

`installer/document-types.iss` is GENERATED — from the one table in
`release/document-types.mjs`, by `scripts/shell-document-types.mjs` — and
`kabmo.iss` `#include`s it. Two halves, both needed:

- `Software\Classes\Applications\Kabmo.exe` is the program entry Windows reads
  to build that menu (`FriendlyAppName` is the label it shows);
- `<ext>\OpenWithProgids` adds Kabmo as an OPTION per extension.

**`OpenWithProgids`, never `Progid`.** The latter takes the extension OVER, and
an installer that silently becomes the default handler for every `.pdf` on the
machine is the one thing this feature must not do. `ChangesAssociations=yes` is
what makes Windows rebuild its cached menu — without it the entries land in the
registry and Explorer keeps serving the old list until the next logon, so a fresh
install looks like it did nothing.

The path arrives on the COMMAND LINE (`"%1"` in the association), which is why
`ShellHost` reads `Environment.GetCommandLineArgs()` in its constructor and
flushes on `NavigationCompleted` through `window.__kabmoOpenPaths`. The rules
live in the LIBRARY (`src/KabmoDesktop/OpenPaths.cs`: `LaunchPaths.From`,
`OpenPathQueue`, `OpenPathsScript.For`) so the suite drives them with no window —
including the Windows-specific fact that a path always carries a backslash, so
the script has to be built by the JSON serializer rather than by concatenation.

The page then grants the file's own directory (`POST /api/fs/grant`) and opens a
tab: a document on the Desktop is outside every workspace the fs routes may read.

## What is not done

- **No signing.** The installer is unsigned: SmartScreen shows "Windows protected
  your PC" until it has enough reputation, and a user clicks *More info → Run
  anyway*. Fixing that needs a code-signing certificate; when one exists, it is
  `SignTool=` in `kabmo.iss` plus one step in `publish-windows.yml`. There is no
  MSIX for the same reason — MSIX requires a certificate bound to a publisher
  identity and refuses to install without one.
- **No bundled server by default.** `LaunchPlan.Resolve()` prefers
  `server\kabmo.exe` beside the app, then `kabmo` on `PATH`, then `bun` + a source
  checkout. Shipping one install that needs nothing on `PATH` means building that
  binary — `docs/milestones/M10-packaging-and-shells.md` (P0) has the measured layout.
- **Snap Layouts is unavailable on the maximise button** (see above).
- **No auto-update.** The shell has no updater; replacing it means replacing the
  folder.
- **The window is not driven by a synthetic pointer in CI.** What can be wrong
  without a window — the server list's rules, the probe, the record reader, the
  wire shape the client parses — is unit-tested; the window itself needs a
  Windows desktop session.
- **The tray is the server's, not the shell's.** `kabmo serve --tray` still works
  and raises its own icon, but the shell deliberately does not pass `--tray` —
  one app, one icon.
