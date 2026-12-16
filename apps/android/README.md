# Kabmo Android shell

A thin Android app that shows a Kabmo console in a WebView. It is a **shell only**:
the server (Bun + `omp` + PTY + `git`) runs elsewhere — a laptop, a workstation, a
NAS — and this app points at it.

Kotlin, no AndroidX, no Compose, no Material. The APK contains the platform
WebView and this source; every dependency added here is weight the shell does not
need.

## Why a shell and not a server

Kabmo's server needs `omp`, a POSIX PTY shell, `git` and `rg` on the host. Android
has none of them, and `ompStartupError()` refuses to boot without the `omp` binary.
The phone is a viewer.

## Requirements

| | |
|---|---|
| JDK | 17 (`JAVA_HOME` must point at it — AGP rejects 8 and 11) |
| Android SDK | `platforms;android-35`, `build-tools;35.0.0`, `platform-tools` |
| Gradle | via `./gradlew` (8.9, pinned in `gradle/wrapper/`) |

`local.properties` is **not committed** — it names the SDK on this machine:

```properties
sdk.dir=/path/to/android-sdk
```

## Build

```bash
cd apps/android
export JAVA_HOME=/path/to/jdk-17
./gradlew :app:assembleDebug
# → app/build/outputs/apk/debug/app-debug.apk      (measured 890,798 B)

./gradlew :app:assembleRelease
# → app/build/outputs/apk/release/app-release.apk  (measured 76,917 B, R8 + resource shrink)

./gradlew :app:testDebugUnitTest
# → 173 tests: URL normalization, zoom math, the overlay's state rules (including
#   what makes a reload a reload), the update decisions (what counts as an APK,
#   what counts as an upgrade, what each installer status means), the manifest's
#   capture permissions, and the wordmark drawable against the README SVG
#   (plain JVM, no emulator)
```

The release APK is **77 KB** because it carries no library: one `classes.dex`,
the five launcher densities, the wordmark vector, and the platform WebView. The
debug build is 891 KB because it is not minified and carries the debug symbols.

Install on a connected device:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

## Signing

**The release keystore is not optional, and losing it breaks every update.** An
APK can only be installed over one signed by the same key: Android refuses a
mismatch with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, and there is no override.
The keystore is the app's identity for as long as it is installed.

The keystore lives outside the repository (`~/Documents/Kabmo-CREDS/kabmo-release.jks`
on the machine that created it, with its password in `.storepass` beside it) and
reaches the build two ways:

- **CI** — the four repository secrets `ANDROID_KEYSTORE_BASE64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`.
  `publish-android.yml` **fails the job** when the base64 secret is absent, and
  then verifies the built APK's certificate against the keystore's own
  fingerprint before uploading.
- **Locally** — `keystore.properties` at `apps/android/` (gitignored):

```properties
storeFile=/absolute/path/to/kabmo-release.jks
storePassword=…
keyAlias=kabmo
keyPassword=…
```

Without that file `assembleRelease` falls back to the **debug keystore** — which
is a different key on every machine and every CI runner. That fallback is why
`v0.2.0`, `v0.3.0` and `v0.4.0` were published under three different
certificates and none could be installed over another. It remains, because a
checkout with no signing material must still produce a buildable APK for a
contributor; it is simply never what the release job does any more.

A keystore can be created with:

```bash
keytool -genkeypair -v -keystore release.jks -storetype PKCS12 \
  -keyalg RSA -keysize 4096 -validity 10000 -alias kabmo
```

`version.properties` carries `versionName=0.5.0` for the signing migration:
every APK up to 0.4.0 was debug-signed with a throwaway key, so 0.5.0 is the
first one that can be upgraded in place. It still needs one uninstall to get
onto a device that holds an older build.

## Updating an installed app

The console's sidebar offers **Update APK** when a newer shell is published.
Tapping it is the whole flow:

1. The shell downloads the APK itself (`ApkInstaller`) into its cache, with a
   progress bar.
2. It verifies the file **before** the installer sees it: it must parse as a
   package, its package name must be `dev.kabmo.shell`, and its `versionCode`
   must be higher than the installed one. A file that fails any of those is
   refused with the reason and nothing is installed.
3. It commits one `PackageInstaller` session, which raises Android's own
   **"Do you want to update this app?"** dialog. Tapping Update finishes it; the
   app is replaced in place, keeping its saved server URL and cookies.

What it cannot do: install silently. Android reserves that for device-owner apps
and Play-managed ones, so a sideloaded shell always shows the confirmation. The
one-time prerequisite is the per-app **"Allow from this source"** toggle, which
the shell opens for you when it is missing.

Anything that is not an APK (the editor's Download button) still goes to
`DownloadManager` and the Downloads folder, unchanged.

Two failure sentences are worth knowing by name, because each has exactly one
fix:

| Message | Meaning |
|---|---|
| `signed with a different key` | The APK and the installed app were signed by different keystores. Uninstall once; every release after that updates in place. |
| `Allow updates from Kabmo` | Android's per-app install permission is off. The dialog's button opens the toggle. |

## Releases

The APK is released by `.github/workflows/release.yml` on every push to `main`
that cuts a version. It is not an npm package: `apps/android` is a private
application, so the only artifact is the `.apk` attached to the GitHub release
the `app` job created.

**Building the APK is a GATE on the release, not a step after it.** The body runs
in two phases and `release.yml` calls it twice:

```
release.yml
  gates ─┐
  e2e  ──┴─> packages ─> marketplace ─> android ─> apk-build ─> app ─> app-publish
                                                  (mode: build)  │
                                                                 └──> apk      ← mode: attach
```

- **`apk-build` runs BEFORE the tag.** It compiles, runs the unit tests, verifies
  the version and the signature, and uploads the APK as a run artifact. `app`
  `needs: apk-build`, so a toolchain that moved, a missing keystore, a Kotlin
  error or a signature mismatch stops the release before anything is tagged or
  published. It used to be built after the tag, and that is the failure this
  shape removes: a build that died left a release already out with no shell
  attached, repaired only by a hand-run dispatch.
- **`apk` only attaches.** It downloads the artifact from the same run and
  uploads it to the release `app` created — `gh release upload` needs the release
  to exist, so it still comes after `app`, but it no longer builds anything, so
  it cannot be the step that discovers a broken APK. Artifacts are scoped to the
  run, so the uploaded bytes are exactly the ones the checks passed.
- **The shell has its OWN version, in `apps/android/version.properties`, and
  the pipeline bumps it.** `versionName` is that number; `versionCode` is still
  the workflow run number, because Android refuses an install whose code does not
  increase and a counter is not a version. The `shells` job runs
  `release/release-shells.mjs` **before** `apk-build` compiles: it reads the
  commits since the version line was last written, asks the same
  `release-rules.js` analyzer the app uses for the level (`fix` → patch,
  `feat` → minor, a `BREAKING CHANGE:` → major), rewrites the one line, and
  commits it. A `chore`/`docs`/`test`-only change to the shell asks for no bump
  and none is written. **The commit reaches `main` only after every shell build
  passed**: `shells` stages it on `release/shell-bump`, `apk-build` checks that
  commit out (the `ref:` input), and `shell-commit` fast-forwards `main` onto it
  once the APK and its four siblings are green — so a failed build cannot leave a
  bumped version on `main` for an artifact that was never produced. Building the
  trigger commit instead would declare the previous version.
- **Why a version of its own.** The number is the entire delivery mechanism: the
  shell appends `KabmoAndroid/<versionName>` to its WebView User-Agent, and the
  console offers a download only when the published asset's version is *newer*
  than that. When `versionName` was the app's release tag, a shell-only fix could
  not reach an installed app unless the server also cut a version — and the number
  it reported said nothing about whether the shell had changed.
- **The artifact is `Kabmo-<versionName>-android.apk`** — the shell's version,
  never the release tag, because `versionFromAssetName` reads the published
  version out of the asset name. The built APK is checked with
  `aapt2 dump badging` against `version.properties` and the run number before
  it is uploaded as an artifact.
- **A shell bump reaches an installed app on the next app release.** The APK rides
  the app's GitHub release rather than having a tag of its own, so the bump lands
  on `main` immediately and the artifact follows with the next tag.
- **Signing is required.** `ANDROID_KEYSTORE_BASE64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` must
  be repository secrets; a missing base64 fails the build job with a named error
  rather than shipping a debug-signed APK. The built artifact's certificate is then
  checked against the keystore's own fingerprint, so a build that fell back to the
  debug key cannot be uploaded. The keystore and `keystore.properties` are deleted
  in an `always()` step.
- **A failed build can be repaired on its own**, without re-running the release:
  dispatch **Publish the Android APK** with the release tag and a higher
  `versionCode`. A dispatch always builds — there is no earlier call in its own
  run to have uploaded an artifact — and then attaches to the tag it was given,
  which is exactly the repair for a release that went out with no shell.
- **The Android unit tests run here, not in `gates.yml`**, so a pull request
  never pays for the Android toolchain.

## First run

1. The app opens **Server settings** (there is nothing to load yet).
2. Type the address — scheme, host and port only: `http://192.168.1.20:3000`.
   A bare `192.168.1.20:3000` works and defaults to `http`.
3. **Test connection** calls `GET /api/health` and reports the server's version,
   port, whether a password is required, and whether it is in demo mode. A
   response from something that is not Kabmo is refused by name.
4. **Connect** saves the address and loads it. It does **not** clear cookies: a
   cookie is scoped to its own host and the session cookie is named per port
   (`omp_session_<port>`), so the address being left cannot reach the one being
   opened — while wiping the jar signed the user out of every OTHER server in the
   list too. Keeping it is what makes switching back resume that server's
   session, exactly as the desktop shells do; the one gesture that ends a session
   is the explicit **Clear cookies** button.

### Launch overlay

From the tap until the console paints, the shell draws a **progress overlay**:
the wordmark, a bar, and one sentence naming what is happening. It is a
**sibling of the WebView in a `FrameLayout`**, never a view inside the page —
the page cannot report its own readiness (its own bundle is what renders the
app), and a page-drawn overlay would vanish exactly when the page fails to load.

- **The wordmark is the artwork README.md embeds, not the app's name in a
  text view.** `res/drawable/kabmo_wordmark.xml` is a port of
  `public/kabmo-wordmark.svg` — the same icon plate, the same three K strokes,
  the same outlined word, the same colours — carried as a VectorDrawable
  because the overlay is platform views and has no SVG renderer. Three things
  differ, and only because a VectorDrawable is not an SVG: every y is shifted
  by `+128.12` (the SVG is authored around a baseline at 0, and a viewport
  cannot start below the origin), the plate is a path rather than a `<rect>`,
  and the gradient is inline as `startX/startY/endX/endY` in viewport space.
  `WordmarkDrawableTest` re-derives the drawable from the SVG — every path,
  every coordinate, the gradient span and its two stops, the stroke weight and
  the per-stroke colours — so the two copies cannot drift apart silently. The
  `app_name` string stays as the `ImageView`'s `contentDescription`: the
  drawable is the mark, not a replacement for the accessible name.

- **The bar is indeterminate until the WebView reports real progress.** A
  determinate bar sitting at 0 is indistinguishable from a stuck one, and the
  first seconds of a cold start are when the user is deciding whether the app is
  broken. Chromium's 0% tick is therefore ignored (`LoadingState.progressed`).
- **100% is not a finish, and progress never moves backwards.** The WebView
  reports 100 before `onPageFinished`, and the server's shell is still fetching
  the client bundle at that point; a redirect restarts the document and reports
  100 then 10 again, which would make the bar snap back and read as a stall.
- **A failed main-frame load keeps the overlay up with the reason** — host not
  found, connection refused, timeout, untrusted certificate, or a catch-all —
  plus **Retry** and **Server settings**. The main-frame test is what makes this
  usable: a page that loads but cannot reach one of its assets reports an error
  too, and treating that as a failed page would cover a console that already
  works.
- **`onPageFinished` does not clear a failure.** A failed load still finishes on
  the error page Chromium renders; hiding the overlay there is exactly the blank
  paper screen with no explanation that the overlay exists to remove. Retry
  reloads the saved address, because the error page is not a document the
  console can recover from.
- **A reload from the console's own header shows the overlay too, and the url is
  the only signal that it is one.** The page's Reload control calls
  `location.reload()`, which the WebView reports as an ordinary document load:
  no reload flag reaches `onPageStarted` and `doUpdateVisitedHistory` says
  `isReload=false` (measured on Android 15). What it does report is the SAME url
  the WebView is already showing, while a `location.href = '/other'` navigation
  reports a different one — so `LoadingState.isDocumentReload(startedUrl,
  shownUrl, phase)` compares them. Two rules make that safe: it only fires from
  `DONE` (`startLoad` arms the overlay itself before `loadUrl`, and a cold
  start's first `onPageStarted` would otherwise restart its own arm), and the
  shown url is latched in `onPageFinished` rather than read from `view.url`,
  which already points at the incoming document once the next load begins.

The rules live in `LoadingState` (pure, JVM-tested — every one of them is an
ordering the platform actually produces) and the drawing in `LoadingOverlay`.

### Staying signed in

The session cookie is HttpOnly with a 12-hour lifetime (7 days with *Trust this
device*), and the shell keeps it across a restart in two ways:

- **`CookieManager.flush()` is called the moment a page finishes loading and on
  every `onPause`.** Chromium persists its cookie store on a timer and on a clean
  shutdown; an app swiped out of recents or force-stopped gets neither, so a
  session created seconds earlier was lost and the next launch asked for the
  password again. Measured on Android 15: the cookie row appeared in
  `app_webview/Default/Cookies` at **t+30 s** after signing in, so closing the app
  inside that window always cost a login. With the flush it is on disk by t+4 s,
  and a force-stop → reopen comes back signed in.
- **A switch between servers keeps every origin's session.** The first build
  called `CookieManager.removeAllCookies` on the switch and on a changed saved
  address, on the theory that "a different origin is a different server". Cookies
  are already scoped — keyed by host, with the session cookie NAMED per port —
  so that call could not protect anything; all it did was sign the user out of
  every server in the list (the reported "the login disappears when I switch").
  A stale cookie the server no longer accepts is answered by the auth gate with
  `302 /login`, not a 401 loop. The desktop trio never clears the jar on
  `servers_activate` for the same reason.

### Page zoom

**Page zoom** is on the same screen: a slider from **50% to 200% in 1% steps**,
with the current percent beside the label and a **Reset to 100%** button.

- **Every whole percent is a position** (151 of them). A 10% grid was the first
  shape and it was too coarse to aim — the size a reader wants is usually one
  notch off where the grid sits, and `setInitialScale` has no sub-percent
  resolution to split the difference with. A `SeekBar` gives ~2px per step across
  a phone's track, and the percent is printed beside the label as the thumb moves
  so the exact value is readable rather than guessed.
- It saves on every change — there is no Apply — because the console behind the
  screen is what the user is judging, and a value that needed confirming could not
  be previewed.
- It applies on the WebView through `setInitialScale`, and the value is
  re-applied on every `onResume`, so it survives navigation and a cold start.
  `WebSettings.textZoom` was deliberately not used: it scales text only and
  leaves layout at 100%, which reflows a two-column phone view into something
  that no longer matches its boxes.
- **The argument is the percent times the display density**, not the percent
  (`ServerConfig.initialScaleFor`). `setInitialScale` counts percent of the
  DEVICE's default scale while the slider counts percent of the PAGE, so passing
  it the bare number is a bug that hides on a 1x emulator and ruins a real phone:
  at density 2.625 a 100% setting rendered at **0.38x**, every position from 50%
  to 100% clamped to that same 0.38x, and 200% only reached 0.76x — the console
  drew its desktop layout on a phone and no slider position appeared to do
  anything. Measured on Android 15 (WebView 124, 1080×2340): with the multiply,
  50/100/200% land on page scale 0.5/1.0/2.0 at densities 1.0, 1.5, 2.0 and
  2.625; without it the same three read 0.19/0.38/0.76 at 2.625.
- **The layout width comes from the WebView, not the page's viewport tag**
  (`useWideViewPort = false`). With it on, Blink pins the page-defined initial
  scale to 1.0 whenever the tag says `width=device-width`
  (`PageScaleConstraintsSet::AdjustForAndroidWebViewQuirks`), so the slider could
  not zoom OUT at all — 50/60/70/80/90/100% all rendered at exactly 1.0x. With it
  off the layout viewport is the device width in DIPs (413 CSS px on that
  1080px/420dpi screen — the same width the tag produced) and every position maps
  1:1. `viewport-fit=cover` still applies: Chromium logs
  `E2E_Used ViewportFitCover` and the safe-area insets resolve.
- **It is not the pinch zoom.** A two-finger spread zooms the VIEWPORT, the same
  gesture Chrome gives a page, and the two are independent: the slider sets where
  a load starts, a pinch overrides it for that session, and a fresh load returns
  to the slider's value (measured: pinch 1 → 2.88, then a cold start back at 1).
  The gesture was switched OFF in the first build (`setSupportZoom`,
  `builtInZoomControls` both false), which is why the shell felt frozen next to a
  browser; all three are on now with `displayZoomControls = false`, so the
  gesture works and no +/- buttons appear.
- A stored value is snapped onto the slider's grid on read (`ServerConfig.zoom`),
  so a percent written by hand — through `adb`, or by an older build — cannot put
  the thumb at one end while the page scales by another value. `ZoomClampTest`
  asserts that for every integer from -100 to 400, and `ZoomScaleTest` pins the
  density conversion (including the page-scale identity Blink computes from it).

**A path is refused on purpose.** Every client call is root-relative
(`fetch('/api/…')`), and both sockets derive their URL from `window.location`, so
`http://host:3000/kabmo` would send `/api/health` to `http://host:3000/api/health`.
The field says so instead of accepting a URL that breaks.

### Notifications while the app is closed

**The console does not post the banners — the server records them and this shell
delivers them.** The first implementation diffed consecutive `sidebar:status`
snapshots in the page, which is invisible the moment Android freezes the
renderer: nothing arrives, nothing is decided, and the backlog the page finally
receives on resume fires every banner in one burst — the reported "no
notification while closed, then all of them at once".

Two halves, and neither is optional:

- **The server decides and records** (`server/lib/notifications/feed.server.ts`).
  A run settling writes an event (kind `finish`/`error`, the failure reason as
  the body), an agent parking a dialog writes `ask`, and each event is gated by
  its own switch (`notifyOnFinish` / `notifyOnAsk` / `notifyOnError`) before it
  is stored. An open page gets the same events over the realtime socket, so
  there is one decision and two transports.
- **The shell holds its own connection** (`NotificationWatchService`) to
  `GET /api/notifications/stream?platform=mobile&after=<id>`. Android keeps a
  background network connection alive only as a FOREGROUND service, and a
  foreground service must show a notification — so this one is opt-in: the
  ongoing row appears only while the shell's own **Notify while closed** switch
  (Server settings) is on, and it is off by default. Its type is `specialUse`,
  not `dataSync`: Android 15 cuts a `dataSync` service off after six hours a day,
  and this one has to outlive a working day. The cookie
  comes from the WebView's own jar (the stream is behind the same session), the
  cursor is persisted per server URL, and the first run sends no cursor at all —
  the server answers that with the newest id, never the outbox, so a fresh
  install does not announce history.

`notification_watch` arms it: the console pushes its own switches on boot and on
every change (`client/lib/notifications/watch.ts`), because the shell has no page
to ask once it is backgrounded. "Armed" is the console's half only: the service
starts when the console's switches AND the shell's **Notify while closed** switch
(`AndroidWatch.backgroundWanted`, default off) agree. It is started from THAT
command, while the console is visible — Android 12+ refuses a foreground-service
start from the background, so starting it in `onStop` would fail exactly when it
is needed. Disarming, or turning the shell's switch off, stops it.

Five rules keep it from being background work with nothing to show for it:

- **The ongoing row is the user's decision, not the console's.** Android does not
  let a foreground service hide its notification, so the service used to put a
  permanent "Agent notifications are on" row on every install that had any
  notification switch on. `backgroundWanted` defaults to false and is written
  only from the app's own Settings screen; a grant refusal flips it back and says
  why, rather than leaving a switch that delivers nothing.

- **The heartbeat is 60 s, and the shell times the read out at 150 s.** The
  stream is idle between events, so liveness is the server's comment frame
  (`HEARTBEAT_MS` in `server/routes/notifications/stream.ts`). 25 s woke the
  radio more than twice as often for the same proof; at 60 s it idles for most
  of the interval. `readTimeout = 0` was the first shape and it fails silently:
  a socket that dies without a FIN (a Wi-Fi to cellular handoff, an expired NAT
  entry) leaves `readLine()` blocked forever, so no banner arrives again until
  the app is reopened.
- **A denied `POST_NOTIFICATIONS` stops the service.** On API 33+ every
  `NotificationPoster.show` is a no-op without the grant, so the socket and the
  ongoing row would be pure cost. `AndroidWatch.setArmed` refuses to start, the
  watcher re-checks on every pass, and `MainActivity.onResume` starts it the
  moment the grant exists.
- **While the console is in front, the PAGE posts and the watcher only advances
  its cursor.** `ShellVisibility` is set from `onStart`/`onStop`; both halves
  posting was a second `notify` for the same tag and id — the shade merged them,
  but the alert was drawn twice and the work was done twice.
- **Doze is best-effort, and that is deliberate.** Nothing holds a wake lock: a
  partial lock would cost more battery than the banner saves, so a notification
  that lands while the device is in deep idle may wait for the next wake. The
  `specialUse` type is what keeps the service itself from being capped.

A banner posted by the page and one posted by the watcher share the tag and id,
so the same event never shows twice.

The wire is pinned by `NotificationWatchTest` (JVM), which is why the payload is
read by the small strict reader in `NotificationWatch` rather than `org.json`:
`org.json` is a stub in that suite, and this parser is the one that must not
drift.

**The banner carries the EVENT's clock and the run's length.** `setWhen(at)` +
`setShowWhen(true)` means a banner delivered when the app is next opened names
when the run ended, not when it was posted — otherwise a backlog of five banners
all claim "now". The duration has no native slot, so it rides `setSubText` as
`48s` / `3m 12s` / `1h 04m` (truncated, never rounded up), and only when the
server knows the start: `session_stream_state.started_at` is written on the
transition INTO `stream` and kept across the later `stream` writes of the same
run, because restarting it would report the last frame's age instead. An `ask`
has no duration and shows no subtext, rather than "0s".

**A session title is stripped of glyphs the shade cannot draw.** Operators paste
Nerd Font icons and Powerline separators into names because a terminal-wide font
renders them; the notification shade uses the system font (Roboto), which has no
Private Use Area coverage, so each icon arrived as a tofu box. `notificationText`
(`shared/lib/notifications/events.ts`) removes the three PUAs, variation
selectors and zero-width controls, then collapses whitespace — before the length
clip, so the budget counts drawable characters. Emoji, CJK and punctuation
survive. An icon-only title falls back to `Kabmo`.

### Getting back to it

**Two entry points: the console's Server chip, and long-press the Kabmo icon →
*Server settings*.**

The chip sits in the DRAWER's title bar (`☰` → server icon), not in the chat
header. Measured at 390px with a password set, the chat header leaves the session
title 89px and a 32px chip plus its gap costs 40 of them (49px left); the drawer
row has ~158px spare and truncates nothing to pay for it. It is a chip and not a
labelled button for the same reason — the name lives in its `aria-label` and in
the panel. The WebView still fills the display and every edge of it belongs to
Kabmo's own chrome: there is no floating button and no edge tab.

The launcher shortcut stays, because it is the only entry point that still works
when the saved address no longer answers — a console that cannot load renders no
drawer to switch from. `SettingsActivity` still edits the ACTIVE server's address;
the chip is where a second server is added and where the window moves between
them.

**The chip exists only in the APK.** The page finds `window.kabmoHost`
(`ServerHost.kt`) and adapts it into the same `__kabmoCall` the desktop shells
install (`src/client/lib/shell/transport.ts`). Commands: `servers_state`,
`servers_add`, `servers_remove`, `servers_activate`, `notification_request`
(`POST_NOTIFICATIONS` on API 33+, asked only when a notification preference is
switched on), `notification_show` (the agent's finished/waiting/failed banner; a
tap opens that session), `notification_state` (the grant WITHOUT prompting:
`areNotificationsEnabled()` plus the runtime permission, answered
`granted`/`denied` with `canOpenSettings: true`), `notification_settings_open`
(the app's notification screen, where a per-app toggle that is off can be turned
back on) and `notification_watch` (arms the background watcher
from the console's own switches). The state command is what lets the console
state "the system is blocking Kabmo" instead of leaving a switch reading "on"
while every banner is dropped. There is deliberately no
`servers_start` / `servers_stop` — a phone has no child process to own — and the
state answers `startable: false`, so the panel never draws the control. The list
is `server_list` in SharedPreferences, migrated once from the single
`server_url` an older build wrote; `ServerListTest` and `ServerWireTest` pin the
migration, the duplicate-origin rule and the exact JSON.

The shortcut intent targets `MainActivity`, not `SettingsActivity`: a shortcut is
launched with the launcher's identity, so a non-exported target is refused
(`Permission Denial: … not exported from uid`). `SettingsActivity` stays
unexported and `MainActivity` opens it when the action arrives — on create and
again in `onNewIntent`, because `singleTask` delivers a re-launch to the running
instance.

**`servers_activate` is answered on the bridge's worker thread, so the relay back
to the UI is part of the contract.** `ServerHost` runs every command on
`serverWork` (a `servers_state` probe is network I/O), and `onActivate` fires from
inside it. `MainActivity.switchServer` therefore hops through `runOnUiThread`
before touching `LoadingOverlay` or `WebView.loadUrl` — both assert the main
thread, and the first build called them inline, which ended the app on the tap
(`CalledFromWrongThreadException`) or, when the throw landed after the address had
been latched, left `loadedUrl` claiming the window was already on the server the
user picked, so no page load ever followed. `startLoad` latches `loadedUrl` now,
which is the one place a load can actually begin.

## The APK download button

The console's sidebar footer carries one control directly after *About*, and it
is one of TWO offers:

| Where | Offer | When |
|---|---|---|
| Inside the APK | **Update** — `Update Kabmo <version> for Android` | the published APK is newer than the one running |
| Chrome / Brave / Firefox **on Android** | **Install** — `Install Kabmo <version> for Android` | an APK is published |
| A desktop browser, an iPad | nothing | an APK cannot be installed there |

The second row exists because a reader on a phone browser may not know the
native shell exists at all — and because nothing is installed there, it names the
newest published APK rather than comparing versions.

Both facts travel on the User-Agent, which the server reads for the very request
that renders the shell — no bridge, no extra round trip:

1. **Which APK is asking.** The APK appends `KabmoAndroid/<version>`, parsed into
   `shellVersion`. A browser has no token.
2. **Whether this is an Android device at all**, parsed into `isAndroid` from the
   `Android` platform token — which an Android tablet also sends (without
   `Mobile`) and an iPad does not.

The third input is the published APK itself: `GET /api/updates/android` scans the
release list and takes the newest one whose assets include an APK, reading the
version from the asset NAME (`Kabmo-1.2.3-android.apk` → `1.2.3`). The release
TAG cannot be used — the APK is attached to the app's release, whose tag names
the *server* version, and the two move independently. It is deliberately **not**
`/releases/latest`: one push publishes three artifacts and the npm packages are
released before the app, so their `kabmo-sdk/v*` release is newer than the one
carrying the APK — asking for the latest answered a release with no APK and the
button disappeared.

An app that is already current shows nothing — a button that downloads the build
already installed is worse than no button — and so does one that is *ahead* of
the published asset (a sideloaded newer build).

The probe is lazy (only when a shell is detected), cached five minutes per
process, and a failure answers `{url: null, latest: null}` rather than a 500: a
button the console cannot back with a link must not appear.

## Plain http, and what it costs

Cleartext is enabled app-wide (`res/xml/network_security_config.xml`), because the
server address is typed at runtime and cannot be listed in a per-domain exception.
The consequences are shown on the setup screen rather than hidden:

| | |
|---|---|
| Password + session cookie | cross the network unencrypted |
| Voice dictation | **unavailable** — `getUserMedia` needs a secure context |
| Clipboard | falls back to `execCommand` |
| Realtime sockets | `ws://` permitted by the same rule |

For a network you do not trust: use a tunnel (Tailscale, Cloudflare Tunnel, Caddy)
and enter the `https://` URL. `--tls` self-signed works only in debug builds, where
`debug-overrides` trusts user-installed CAs; a release APK fails closed on an
unknown issuer and says so.

## Opening a document from another app

Kabmo appears in the chooser for the types its editor can render — a `.pdf` from
Files, a `.docx` attachment in Gmail, a spreadsheet in Drive — for both
**"Open with"** (`VIEW`) and **"Share to"** (`SEND`).

The filters are GENERATED from `release/document-types.mjs` by
`scripts/shell-document-types.mjs` (`bun run shell:docs`), into the marked region
of `AndroidManifest.xml`. Three things about them:

- **Two filters, not one per type.** Every `<data>` inside ONE filter is OR'd for
  `mimeType`, so one `VIEW` and one `SEND` carry the whole list.
- **`BROWSABLE` on `VIEW` only.** It is what lets a Downloads entry or a browser
  link reach the app; a share carries no browsable URI, and the category there
  would be a claim about the intent that is not true.
- **No `android:priority`.** A priority makes Kabmo the PREFERRED handler for a
  type, which is the same overreach as `CFBundleTypeRole: Owner` on macOS. Kabmo
  offers itself; the user decides.

The MIME list is the table's, which means a format Android's own `MimeTypeMap`
does not know (`.md` on some devices) will not offer Kabmo. That is an honest
gap: declaring `application/octet-stream` to catch it would put Kabmo in the
chooser for every unknown file on the phone.

### Why the bytes travel through the page

The desktop shells hand over a PATH and the server opens it — they are on the
same machine. A phone is not: the console may be across the room or across the
world, so a file picked here exists only on the DEVICE and the server can never
read it. `POST /api/fs/grant` would be granting a path on a machine that has
never seen the file.

So `MainActivity.deliverDocument` reads the content URI (off the UI thread — a
20 MiB document over a slow provider is not main-thread work), base64-encodes it
and pushes it into the page in chunks: `__kabmoOpenFiles([{id,name,mimeType,size}])`
first, then `__kabmoOpenChunk(id, base64, last)` repeated. The page decodes only
on the final chunk, so a transfer that dies halfway can never open as a
truncated document. `DeviceFiles` holds the rules and `DeviceFilesTest` pins
them on the JVM — the name (a provider that reports only `document` needs the
type's extension, or a PDF opens in the code editor), the base64 chunk boundary
(a cut inside a group decodes to different bytes) and the JSON quoting (a
filename may contain a quote).

A document that arrives before the console has loaded is QUEUED and flushed on
the first `onPageFinished` — the cold start is the common case, because the app
was launched by the file.

**The tab is READ-ONLY**, and says so: there is no path to write back to and no
writable handle, so a Save would have nowhere to go. Share a paragraph instead of
a file and it opens as a `shared.txt` — the manifest lists `text/plain` for
`SEND`, so a chooser entry that did nothing would be a promise the app cannot
keep.

## What the WebView implements, and why each matters

Every one of these is a Kabmo feature that dies silently without it:

| WebView hook | Feature it keeps alive |
|---|---|
| `onShowFileChooser` | the composer's 📎 attach button |
| `onPermissionRequest` + `MODIFY_AUDIO_SETTINGS` | composer dictation (the mic) and the pairing camera — the chrome client grants the capture resource, and the manifest declares the permission Chromium's audio path needs before it will open a capture device |
| `onCreateWindow` | provider OAuth login (`window.open(…, '_blank')`), release notes, social links |
| `setDownloadListener` + cookie forwarding | the editor's Download button |
| `onReceivedSslError` | a named refusal instead of a blank page |
| `shouldOverrideUrlLoading` | external links leave the shell instead of replacing Kabmo — and a SUBFRAME is answered first, so the user browser panel's `<iframe>` keeps its page (`request.isForMainFrame`) |
| `window.__kabmoBack()` | the back button closes the drawer / editor / settings first |
| `window.__kabmoBackGesture()` + predictive back | on Android 14+ an edge swipe streams its edge and progress to the page, which drives the drawer live (opening it from the main screen, closing it when already open) and claims the completed gesture; Android 13 gets the callback without the live phases, so the touch-origin claim still turns the finished gesture into a drawer |
| `onTrimMemory` | the shell survives a low-memory moment instead of being killed: the renderer releases what it can rebuild, and a critical level also drops the HTTP cache and pauses timers (`TrimPolicy`) |

The back button is a **page-delegated** decision: Kabmo's phone layout keeps its
screens in React state (`MobileLayoutWrapper`'s `currentScreen`), not in the URL,
so `history.back()` alone would reopen a previous session while leaving the drawer
that opened it on screen. `src/client/lib/native/back.ts` owns the handler stack;
the shell calls it and falls back to WebView history, then to `finish()`.

The manifest opts into **predictive back** (`enableOnBackInvokedCallback`), so
from Android 13 the platform calls the shell's registered callback instead of
`onBackPressed`. Android 14 also reports the gesture's progress and originating
edge; `MainActivity` forwards each phase to `window.__kabmoBackGesture`, and the
page answers `commit` with `true` when it started a drawer preview. A page that
did not claim it (a drawer, editor or dialog already on screen) returns `false`
and the legacy delegate closes that surface.

## Layout

```
apps/android/
├── app/src/main/
│   ├── AndroidManifest.xml          cleartext, launcher shortcut, single Task
│   ├── java/dev/kabmo/shell/
│   │   ├── MainActivity.kt          WebView + launch overlay + back
│   │   ├── LoadingOverlay.kt        wordmark, progress bar, failure sentence, Retry
│   │   ├── LoadingState.kt          the overlay's rules (pure, JVM-tested)
│   │   ├── SettingsActivity.kt      native server settings (first run too)
│   │   ├── KabmoWebView.kt          settings, cookies, origin comparison
│   │   ├── KabmoWebViewClient.kt    navigation policy, reload signal, SSL refusals
│   │   ├── KabmoChromeClient.kt     window.open, file chooser
│   │   ├── KabmoDownloads.kt        DownloadManager + session cookie
│   │   ├── HealthProbe.kt           GET /api/health
│   │   ├── ServerConfig.kt          storage + URL normalization
│   │   ├── ServerList.kt            the servers it knows, and the rules (pure, JVM-tested)
│   │   ├── ServerWire.kt            the `servers_state` JSON the page reads (pure, JVM-tested)
│   │   ├── ServerHost.kt            the page's server commands (`@JavascriptInterface`)
│   │   └── ServerMessages.kt        one refusal sentence, shared with SettingsActivity
│   └── res/                         strings, colours, theme, icons, xml
│       └── drawable/kabmo_wordmark.xml  the README wordmark as a VectorDrawable
├── build.gradle.kts                 AGP + Kotlin pins
└── gradle/wrapper/                  Gradle 8.9
```

## Client-side counterpart

Two files in the main app serve this shell:

- `src/client/lib/native/back.ts` — `window.__kabmoBack()` (the handler stack,
  which is how the hardware back button closes a drawer, the editor or a dialog
  before the shell walks WebView history) and `window.__kabmoBackGesture()`
  (the predictive stream, owned by the phone layout's drawer drag). Inert in a
  browser: the shell is the only caller, and `main.tsx` installs both
  dispatchers unconditionally because a function nothing calls costs nothing.
- `src/client/lib/shell/transport.ts` — adapts `window.kabmoHost` into the same
  `__kabmoCall` the desktop shells install, so the Server chip in the drawer is
  drawn on the first paint with no per-shell branch in the UI.
