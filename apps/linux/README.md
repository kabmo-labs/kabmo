# Kabmo desktop shell (Linux, native)

A window around a Kabmo console, for Linux. The shell is **thin**: it decides
which server the window is on, starts and stops a LOCAL one, and owns the window
chrome. Every product surface is the server's own page — the client is
same-origin relative, so a WebKitGTK webview on the real `http://host:port` URL
runs it unmodified.

Rust + GTK 3 + WebKitGTK 4.1. It is the **port of `apps/macos`** (the macOS
shell) and `apps/windows`, not a second design: the same server list, the
same ownership rule, the same bridge contract, the same launch behaviour and the
same rules suite. Nothing above `src/client/lib/desktop/` forked.

## Why GTK 3 + WebKitGTK, and not a framework

| | this shell | macOS shell | Windows shell |
|---|---|---|---|
| runtime in the bundle | none (system WebKitGTK) | none (system WebKit) | none (system WebView2) |
| language | Rust | Swift | C# |
| window chrome | `set_decorated(false)` + `begin_resize_drag` on the edges | `NSWindow` subclass | `WindowChrome` |
| drag region | **the page reports it** (see below) | selector hit test in `sendEvent` | `app-region: drag` |
| window buttons | **the page draws them** | system traffic lights | the page draws them |
| file drop gives a **path** | yes (`selection_data` URI list) | yes — the shell reads the pasteboard; the page gets bytes only | yes |

The three shells differ only where the platform forces it, and each difference is
stated below rather than hidden.

## Two servers, one window

- **Mode A — local.** The shell spawns `kabmo serve --foreground --port <p>` in
  **its own process group** (`process_group(0)`), then waits for `/api/health` —
  the CLI's own readiness rule, never a parsed log line. Stop signals the GROUP,
  so the PTY shells and plugin children go with it.
- **Mode B — remote.** A URL the user adds. Nothing is spawned.

Both appear in one list, beside the servers **found on this machine**: a
`kabmo serve` in a terminal, `bun run dev` or a login entry writes
`<data>/run/<port>.json` from the process that owns the port, so it is discovered
on every read rather than stored. Those can be connected to but **not** stopped —
this window did not start them.

**The data directory is never overridden.** The managed server inherits the
environment, so its database stays where `kabmo serve` puts it (`~/.kabmo`) and
`kabmo status` keeps seeing the instance the window is on. The shell's own list
lives at `$XDG_CONFIG_HOME/Kabmo/servers.json` (else `~/.config/Kabmo/`), and the
window's own geometry in `window.txt` beside it.

### Ownership is a recorded pid, not a guess

`spawned` in that JSON maps `local:<port>` → the pid **this shell** spawned. It is
the only thing that makes a row `owned`, and the only thing a later launch may
adopt. A force-quit (SIGKILL, a crash, a logout) never runs the window's cleanup,
so its children keep serving — the next launch adopts exactly its own orphans from
that map. A server started by hand answers on a port and appears in the same
records, and is deliberately never adopted.

## The window bar

`set_decorated(false)` on a `GtkWindow` whose content is the page. Everything a
native title bar does for free then has to be done here:

- **Move.** The page reports it. `data-drag-region` is still the marker, and the
  shell's bootstrap script walks up from the press and stops at anything
  interactive — the same rule the macOS shell's selector applies. **This is the
  one place the port differs in kind, and the reason is measured:** GTK gives the
  window every press before the webview (`connect_button_press_event` fires
  first), but `run_javascript` is ASYNCHRONOUS, so the answer arrives after the
  button state has moved on — a press that never moved would still start a
  move-drag and swallow the click and the double-click. So the page decides from
  the press it already receives, and posts `window_drag` once the pointer has
  moved 4px. `-webkit-app-region` is not an option: it is a Chromium property and
  WebKitGTK ignores it entirely.
- **Resize.** An undecorated window has no resize border, so a press within 5px
  of an edge or corner starts `begin_resize_drag`, and the pointer's cursor
  advertises it. Measured under Xvfb + openbox: a press on the east edge and a
  drag widened the window 1280 → 1328.
- **The three buttons are drawn by the PAGE** (`WindowControls`), because
  `windowControls: true` in the shell's identity says so. A `GtkOverlay` child
  does receive clicks over a webview (measured: an overlay button got the click
  and the page did not), so native buttons would work — but the page's set already
  exists for Windows and is tested, and a second set would be a second thing to
  keep in step. They render on BOTH layouts, because this window can be narrower
  than the app's 768px layout breakpoint (`MIN_WIDTH` is 720) and the phone
  layout used to draw none — a narrowed window had no way to close, minimise or
  maximise. Verified end to end: the square control maximized the window to the
  full screen and restored it to its previous geometry, the first control
  minimized it, and the last closed it.
- **Double-click** obeys `gtk-titlebar-double-click` (`toggle-maximize` by
  default, also `maximize` and `minimize`) — a native bar reads that preference,
  so a page-drawn one has to.
- **Right-click on the bar** raises the menu a native bar offers: Move Window,
  Reload, Toggle Developer Tools, Settings…, About Kabmo, Actual Size, Zoom In,
  Zoom Out, Minimize, Zoom/Restore, Enter/Exit Full Screen, Close. `F10` opens the
  same menu, so it is reachable without a pointer.
- **Full screen** is `F11`, and the page must not slide under a panel: GTK's own
  full-screen handling owns that, so no inset correction is needed here.
- **Shortcuts**: `Ctrl+R` reload, `Ctrl+Shift+I` inspector, `Ctrl+0` actual size,
  `Ctrl+±` page zoom (the same clamped ladder the menu walks), `Ctrl+,` settings,
  `Ctrl+M` minimise, `Ctrl+W` / `Ctrl+Q` close, `F10` the bar's menu, `F11` full
  screen.

## The bridge

The shell injects a user script at document start:

```js
window.__kabmoDesktop = { platform, shellVersion, overlayTitlebar, windowControls }
window.__kabmoCall(method, params) → Promise   // posts to the `kabmo` message handler
window.__kabmoReply(id, ok, payload)           // what the shell evaluates back
```

Commands: `desktop_info`, `servers_state`, `servers_add`, `servers_remove`,
`servers_activate`, `servers_start`, `servers_stop`, `notification_request`,
`notification_show` (a `notify-send` banner; its "Open" action opens that
session), plus the window verbs
`window_minimize`, `window_maximize`, `window_close`, and the chrome intents
`window_drag`, `window_toggle`, `window_menu` (posted with id 0, since there is
nothing to answer). There is no capability file and no per-origin allowance: the
shell owns the webview, so the page cannot be anything but one this window chose
to load.

`notification_state` and `notification_settings_open` are deliberately **not**
answered here: the freedesktop spec exposes no queryable grant and no portable
screen for it (GNOME, KDE and XFCE each spell it differently), so the console
keeps `unknown` — no "the system is blocking us" dialog. The banner still carries
the selected sound: `sound-file` is handed to the daemon, or — when
`GetCapabilities` advertises no `sound` — the shell plays the embedded preset or
the uploaded WAV written to `XDG_RUNTIME_DIR` itself and passes `suppress-sound`. Only macOS and iOS can answer the grant question.

The transport is the **same contract the macOS and Windows shells install**, so
`src/client/lib/shell/transport.ts` is shared verbatim. Verified against a real
page in the running shell: `servers_state` answered, and the `servers_add` that
followed it landed in `servers.json` with the label the page built from the
answer.

### A command runs ON the GTK loop

`connect_script_message_received` is delivered on the main thread, so a command
that blocks there freezes the whole shell — and a busy loop cannot run
`delete_event` either, which is why a long command also reads as "the app will not
quit". That is not hypothetical: the shutdown itself used to run `stop_all` on
the loop and the window went "not responding" for the whole wait (see
`wire_shutdown`).

`update_apply` was the worst case: a `ureq` download whose own read timeout is
120 s, parsed, verified and renamed inline. It is now answered by `start_update`
in `main.rs` — everything cheap (the AppImage check, the one-job guard, the
refusals) is decided in the same tick so the page is never left waiting on a job
that never started, the blocking half runs on a thread, and the answer is
delivered by `timeout_add_local`, because the reply script and the window are GTK
objects and `reply_now` is the only place that evaluates one. A worker that dies
without answering still answers the page, and the restart is scheduled from the
loop through `schedule_relaunch`, only when the install actually succeeded
(`update::outcome`), so a refused update cannot come back as the image it already
runs.

`servers_start` and the start half of `servers_activate` are deferred the same
way, because they carry the same budget: `Deps::start` only spawns
(`Supervisor::spawn`), and `system::wait_until_ready` — address and pid only, so
it is safe on a worker thread — does the waiting. `ServerStore::start` therefore
answers a `StartResult` (id, address, pid) and `activate` answers
`(url, Option<pid>)`, which is how the shell knows whether anything was started
to wait for. The reply is held until the wait lands, and a start that never
answers is stopped before the page is told — otherwise the next Start would
refuse with "already starting on that port" for a process nothing can see.

A link to another origin — every `target="_blank"` in the console, an OAuth
launch — leaves the console and opens in the user's browser via `xdg-open`. The
same-origin check is what keeps a login flow from replacing the app with a
provider's page.

**A SUBFRAME never leaves, and this engine cannot always say which frame it is
looking at — measured, not assumed.** The console embeds the user's own browser as
an `<iframe>` (`src/client/components/workspace/user-browser-panel/`), so a
cross-origin load inside one is CONTENT: sending it to `xdg-open` made the panel
unable to browse at all (the reported symptom — a typed URL opened a browser
window instead of the panel). WebKitGTK only gained frame identity in **2.56**
(`webkit_navigation_action_get_target_frame_info`); on 2.52.6, probed with a real
iframe in this container, `webkit_navigation_action_get_frame_name` answered NULL
for a subframe load, the request carried no `Sec-Fetch-Dest`, and a frame
navigation was byte-identical to a document one (`Referer` present, user gesture
set). So `navigation::decide_for` takes `Option<NavigationFrame>`, and `None` —
"the engine cannot tell" — keeps http(s) navigations INSIDE and still sends a
scheme no frame can render (`mailto:`, `tel:`) to the system. That direction costs
nothing the console produces: every external link it draws is `target="_blank"` or
`window.open`, which arrive at `connect_create`, not here.

### The name

The app is **Kabmo** everywhere a user can see it, and that is four independent
facts rather than one string: the window title, the About panel, the launcher
entry's `Name=`, and the process name — which is what the window manager labels
the taskbar entry with. The last one is the trap: GTK derives it from the
executable's FILE NAME, so a binary called `kabmo-desktop` put that string in the
window list while the window's own title said Kabmo. The binary is therefore named
`Kabmo` (the crate keeps its lowercase name, because Cargo names are lowercase and
it is never published), `main` sets `prgname`/`application_name` from the one
`APP_NAME` constant before GTK starts, and the launcher's `StartupWMClass` is that
same word. Measured on a running window after the change:
`WM_CLASS(STRING) = "Kabmo", "Kabmo"`, `WM_NAME = "Kabmo"`, and `/proc/<pid>/comm`
= `Kabmo`. This is the same fix the macOS shell made by naming its SwiftPM product
`Kabmo`; `release/linux.test.js` asserts all four surfaces together.

### The version

`version.properties` is the ONLY place the shell's version is declared. `build.rs`
bakes it into the binary as `KABMO_SHELL_VERSION`, which is what the page receives
as `shellVersion` — never `CARGO_PKG_VERSION`, because the crate is never published
and two numbers for one build is the drift the file exists to prevent. A missing or
unparsable line FAILS the build.

**Never bump it by hand.** `.github/workflows/release.yml`'s `shells` job runs
`release/release-shells.mjs`, which ranges from the commit that last wrote the
version LINE (`git log -L`) over `apps/linux`, derives the bump level from the
same Conventional Commits rules the app uses, and commits the result — all five
shells in ONE commit, staged and published only after every shell build passed
(`shell-commit` fast-forwards `main` onto it). The `chore` it
commits releases nothing on its own.

There is deliberately **no User-Agent token**, unlike the Android and iOS shells.
Those two are downloaded *from the console*, which compares the published asset's
version against the one the running shell reports on every request.

The console still offers this app an **update**, and the version arrives over the
bridge instead: `build.rs` bakes `version.properties` into the binary as
`KABMO_SHELL_VERSION`, the shell reports it as `__kabmoDesktop.shellVersion`, and
the sidebar compares it against the published asset. A UA token would mean every
asset request carried it for a string the bridge already supplies.

### Releasing

`.github/workflows/publish-linux.yml` is the reusable body. `release.yml`'s
`linux-build` job calls it with `mode: build` and the staged shell-bump commit
(`ref: ${{ needs.shells.outputs.ref }}`) BEFORE `app` tags — so
a compile error, a missing `libwebkit2gtk-4.1-dev`, or a rules-suite failure stops
the release instead of shipping a tag whose GitHub release carries no shell — and
`linux-app` calls it again with `mode: attach` after the release exists. It builds
**both architectures** natively (`x86_64` on `ubuntu-latest`, `arm64` on
`ubuntu-24.04-arm`), and each row produces every format listed below — the
`.tar.gz`, the `.deb`, the `.rpm` and the `.AppImage`.

## Package formats

Each release carries the shell in **five shapes**, because "how do I install this"
has a different answer per distribution:

| Asset | Who it is for | How it installs |
|---|---|---|
| `Kabmo-<v>-linux-x86_64.tar.gz` | anyone, no root | unpack, `./install.sh` → `~/.local` |
| `Kabmo-<v>-linux-amd64.deb` | Ubuntu, Debian, Mint, Pop!_OS | `sudo apt install ./Kabmo-….deb` |
| `Kabmo-<v>-linux-x86_64.rpm` | Fedora, RHEL, Rocky, openSUSE | `sudo dnf install ./Kabmo-….rpm` |
| `Kabmo-<v>-linux-x86_64.AppImage` | Arch, NixOS, immutable distros | `chmod +x`, run it |
| `Kabmo-<v>-linux-x86_64.AppImage.zsync` | `AppImageUpdate` | delta updates |

Built by three scripts beside `build-app.sh`, each invoked from the matrix in
`publish-linux.yml`:

- `package-deb.sh` — `dpkg-deb`, `Depends: libgtk-3-0t64, libwebkit2gtk-4.1-0`.
  The `t64` suffix is not cosmetic: Ubuntu 24.04 renamed GTK 3's runtime package
  in the 64-bit `time_t` transition, and a `.deb` naming the old `libgtk-3-0`
  there is **uninstallable** — apt answers "no installation candidate" rather
  than naming a missing library.
- `package-rpm.sh` — `rpmbuild`, with the Fedora-family names (`gtk3`,
  `webkit2gtk4.1`). The build host is Ubuntu, so its own package names are the
  wrong ones for the machine the RPM installs on; a spec that copied them builds
  cleanly and then resolves on nothing.
- `package-appimage.sh` — `appimagetool` (pinned), with
  `APPIMAGE_EXTRACT_AND_RUN=1` because a container or a minimal runner has no
  `/dev/fuse`. The `.zsync` is generated when `zsyncmake` is present, and
  `appimagetool` writes it into the **current directory**, so the script runs it
  from inside the output directory — an absolute destination silently leaves the
  delta metadata behind.

**The AppImage is not self-contained the way an Electron one is**, and that is
deliberate: the shell links GTK 3 and WebKitGTK 4.1, which are large system
libraries with their own theme, font and sandbox integration. Bundling them
produces an app that starts and then cannot render text. So it carries the shell
and expects the same two libraries a `.deb` declares — what it buys is that it
needs no package manager and leaves nothing behind.

The `.deb` and the `.rpm` name the architecture in their **own** ecosystem's
spelling (`amd64`/`arm64` for dpkg, `x86_64`/`aarch64` for RPM and AppImage),
which is why the workflow's matrix carries both `deb` and `host` alongside the
asset label `arch`. One spelling reused across all three would produce packages
that install on nothing.

## Installing

The released archive unpacks to a `Kabmo/` directory, and `install.sh` inside it
is the whole installer:

```bash
./install.sh                  # → ~/.local (no root)
PREFIX=/usr sudo ./install.sh # system-wide
./install.sh --uninstall      # removes what it placed
```

It places three files — `bin/Kabmo`, the 512×512 icon and
`share/applications/kabmo.desktop` — and refreshes the desktop and icon caches
when the tools exist.

**The launcher entry is GENERATED, not shipped ready-made, and that is load
bearing.** A `.desktop` file's `Exec` takes an absolute path, while a tarball
unpacks wherever the user put it, so only the installer knows where the binary
landed. The first version tried to dodge that with
`Exec=sh -c 'exec "$(dirname "$1")/Kabmo"' sh %k`, which
`desktop-file-validate` rejects outright — the Desktop Entry spec has no single
quotes, and `$` must be escaped inside a quoted argument:

```
error: value "sh -c 'exec "$(dirname "$1")/Kabmo"' sh %k" for key "Exec"
       contains a reserved character "'" outside of a quote
```

An invalid entry fails **silently**: the menu lists the app and clicking it does
nothing, which reads as a broken app rather than a broken file. So
`scripts/kabmo.desktop.in` is a template of `@EXEC@` / `@TRY_EXEC@` / `@ICON@`
tokens, the installer substitutes the paths it just chose, refuses to install
while any token is unresolved, and validates the result with
`desktop-file-validate` when that tool is present.

The `Exec` value is always **quoted**, because a space is a reserved character in
`Exec` and the validator does NOT catch an unquoted one — measured: it accepts
`Exec=/tmp/my prefix/bin/Kabmo`, while a launcher splits that into two arguments
and starts nothing. `TryExec` is a bare path for the same reason inverted:
quoting it would make the desktop environment look for a file whose name starts
with a quote.

`publish-linux.yml` runs the installer into a throwaway prefix on every release
and checks what it placed, so a template token the script stopped filling in fails
the build rather than the user's menu.

### Documents: "Open With" and a double-click

The entry declares `MimeType=` for every type the editor can draw (PDF, DOCX,
XLSX/XLSM, markdown, CSV/TSV, SVG, images, plain text, JSON) and
`Exec=@EXEC@ %F` — the `%F` is what makes Kabmo a document handler: without it
the launcher starts the app and DROPS the file the user double-clicked.

Both come from the same one table the macOS plist and the Windows installer are
rendered from (`release/document-types.mjs`, via
`scripts/shell-document-types.mjs`). `build-app.sh` writes the MIME list to
`mime-types.txt` in the archive, and `install.sh` plus all three packagers
(`.deb`, `.rpm`, `.AppImage`) substitute it — a published tarball carries no
`scripts/` directory, so a list hard-coded in the installer would be a fourth
copy that drifts silently.

A comment line in this format starts with `#`, never `;`: `;` is the LIST
separator inside a value, so a `;` comment is an unparseable key that
`desktop-file-validate` rejects and the launcher then does nothing at all. The
first version of this template used `;`.

The paths arrive two ways, and both are needed:

- **argv**, which is what `%F` produces — read before any GTK object exists;
- **`GApplication`'s `open` signal**, which is what a file manager sends to an
  ALREADY-RUNNING instance.

`Gio.ApplicationFlags::HANDLES_OPEN` is what enables the second one; without it
a second launch ignores the file. With it, a launch that carried files emits
`open` INSTEAD of `activate`, so `ensure_shell` builds the shell for whichever
signal arrives first, and the argv batch is queued only when the shell is
actually built — otherwise a later activation from the dock re-queued the file
the app started with.

`OpenPathQueue` (`src/open_paths.rs`) takes and de-duplicates, and the flush runs
on a finished load through `window.__kabmoOpenPaths`; `rules/open_paths.rs` pins
both rules plus the argv filter (executable, flags, relative paths, missing
files, `file://` URLs). The page then grants the file's own directory
(`POST /api/fs/grant`) and opens a tab, because a document in `~/Downloads` is
outside every workspace the fs routes may read.

## Build

```bash
cd apps/linux
cargo build                            # library + app + rules suite
cargo run --bin kabmo-desktop-tests    # the rules, no display needed
scripts/build-app.sh                   # → build/Kabmo/ (binary, template, icon, install.sh)
```

Dependencies, on Debian/Ubuntu:

```bash
sudo apt install build-essential pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev \
                 desktop-file-utils   # only for install.sh's own validation
```

and the equivalent `gtk3-devel` / `webkit2gtk4.1-devel` packages elsewhere. The
crate asks for the `v2_34` WebKitGTK feature — the floor the shell's API use
actually needs, which is `WebContext::memory_pressure_settings` — rather than the
newest, so Ubuntu 22.04 (WebKitGTK 2.36) and Debian 12 (2.40) are supported. The
setting is what makes the web process trim under pressure: one long session
measured 817 MB of physical footprint against a 12.6 MB JS heap, so none of it is
memory a page-level collection can return (see `src/memory.rs`).

### Where the code lives

| file | what it owns |
| --- | --- |
| `src/main.rs` | the app: `main`, the `Shell` struct, and the wiring (bridge, navigation, keys, shutdown, boot) |
| `src/chrome.rs` | the window's own behaviour: the shortcut table, `window.txt`, the webview's data directories, the page's drag/double-click/contextmenu intents, external links |
| `src/commands.rs` | the commands the page may issue, and their answers |
| `src/store.rs` | the server list, its persisted shape, and the ownership rule |
| `src/system.rs` | `XDG` paths, the health probe, local-server detection, and the supervisor that owns a spawned child's process group |
| `src/bridge.rs` | the injected JS, the call parser, the reply script, and the `desktopInfo` payload |
| `src/open_paths.rs` | the files the OS handed over: the argv filter, the queue, and the `__kabmoOpenPaths` script |
| `src/splash.rs` | the launch overlay's RULES: four phases, the progress arithmetic, the reload test, the sentences, and the stylesheet the fill needs |
| `src/splash_view.rs` | the overlay's widget: the wordmark, the bar and its sweep timer, the sentence, and the two actions |
| `src/server_settings.rs` | the splash's server settings RULES: the field's prefill, the picker's rows, and what a submitted address must pass |
| `src/settings_dialog.rs` | the GTK dialog that draws them: the address field, the remembered rows, Connect |
| `src/wordmark.rs` | the SVG path parser and the cairo painter for the README's lockup |
| `src/wordmark_data.rs` | GENERATED from `public/kabmo-wordmark.svg` by `scripts/shell-wordmark.mjs` |
| `src/memory.rs` | when the web process should trim: the pressure thresholds, and why a policy WebKit would refuse is never handed to it |
| `src/window.rs` | the undecorated window, edge resizing, the bar and its menu, zoom, and the geometry arithmetic |
| `rules/` | the rules suite, an ordinary executable split by domain (`support.rs` holds the runner and the fakes, the rest one file per rule family) — `bun test` has no analogue for a Rust crate |

## What is not done

- **No bundled server.** `resolve_launch()` prefers `server/kabmo` beside the
  binary, then `kabmo` on `PATH`, then `bun` + a source checkout. Shipping one
  install that needs nothing on `PATH` means building that binary per target —
  `docs/milestones/M10-packaging-and-shells.md` (P0).
- **No Flatpak or Snap.** `scripts/build-app.sh` produces a directory and an
  `install.sh`; a sandboxed package needs the WebKitGTK portal wiring, which is
  its own project.
- **No auto-update.** The shell has no updater; replacing it means replacing the
  binary.
- **The window itself is not driven by a pointer in CI.** What can be wrong
  without one — the server list's rules, the probe, the record reader, the bridge's
  wire shapes, the edge arithmetic, the splash's progress and reload rules, the
  splash's stylesheet, and the wordmark's parser against the SVG — is unit-tested.
  The splash itself was verified under Xvfb: against a dead port it renders the mark,
  the sentence and the two actions in the error tone; against a server that stalls, the
  mark and the sweeping bar. The actions are painted by `splash_css` — a bare
  `GtkButton` is Adwaita's grey plate, which no palette can reach — so the filled
  (ink) and outlined (paper) pair are stylesheet rules, and the rules suite asserts
  them.
  **The splash's SIZE is a GTK rule, not a style choice, and it was wrong.** A
  `GtkOverlay` allocates its overlay child at that child's own requested size and
  honours its alignment, so a single `GtkBox` carrying `halign/valign = Center` was
  allocated **180x105 inside a 2200x1300 window** — measured under Xvfb, which is
  the same "small box instead of a full-screen overlay" the macOS shell had for a
  different reason. A splash that small covers nothing: the page shows around it,
  and a press outside it reaches a console the user cannot see, defeating
  `set_overlay_pass_through(false)`. The widget is therefore two boxes — an outer
  fill that carries `.kabmo-splash` and paints the paper, and an inner column that
  centres the content — and `rules/splash.rs` pins the stylesheet's background
  because a `GtkBox` draws none of its own, so the fill would otherwise be
  allocated the whole window and still show the page through it. Verified by
  pixel census against a deliberately blue page: the fill covered the window
  (2,761,319 paper pixels of 2,860,000) with **zero** page pixels visible.
  The window was verified by hand under Xvfb + openbox: a press on the header and a
  drag moved it (`X 60→120, Y 20→60`), a press on the east edge and a drag widened
  it (1280→1328), the page's square control maximized and restored it
  (1280×860 ⇄ 1400×900), the first control minimized it, the last closed it, and a
  real page's `servers_state` → `servers_add` round trip landed in
  `servers.json`. A CI job would need a compositor plus `xdotool`; a shell without
  a window manager cannot move anything at all, because `begin_move_drag` is a
  window-manager operation.
- **Canvas and WebGL in WebKitGTK are the least predictable of the three engines.** The
  terminal (ghostty-web, Canvas 2D), Shiki and mermaid all work, but a driver
  without hardware acceleration falls back to software rendering. That is the
  risk `docs/milestones/M10-packaging-and-shells.md` names for this platform, and it is
  why the shell does not bundle a second engine.
- **Dictation is wired, not exercised on a device here.** `configure_view` turns
  on `WebKitSettings:enable-media-stream` (WebKitGTK ships it off, so
  `navigator.mediaDevices` does not exist without it) and answers the
  `permission-request` signal for audio/video capture only — WebKitGTK denies
  every request the embedder does not answer. The release job compiles the crate;
  the first real recording on Linux is the proof.
- **The tray is the server's, not the shell's.** `kabmo serve --tray` still works
  and raises its own icon, but the shell deliberately does not pass `--tray` —
  one app, one icon.
