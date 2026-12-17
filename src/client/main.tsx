import { hydrate } from 'preact';
import { App } from '@/client/App';
import { bootSyntax } from '@/shared/lib/code/highlighter';
import { warmSyntaxTokenizers } from '@/shared/lib/code/highlighter-warmup';
import { primeKabmoSettings, readKabmoSetting } from '@/shared/lib/settings/client';
import { initDocumentTheme } from '@/client/hooks/ui/theme';
import { initDocumentLocale } from '@/client/hooks/ui/locale';
import { registerCustomThemes } from '@/shared/lib/theme/catalog';
import { sanitizeCustomThemes } from '@/shared/lib/theme/custom';
import { initChatWidthMode } from '@/client/hooks/chat/timeline/width-mode';
import { initSurfaceStyle } from '@/client/hooks/ui/surface-style';
import { initBorderStyle } from '@/client/hooks/ui/border-style';
import { initChromeStyle } from '@/client/hooks/ui/chrome-style';
import { initMobileChromeStyle } from '@/client/hooks/ui/mobile-chrome-style';
import { initIconStyle } from '@/client/hooks/ui/icon-style';
import { primeWindowChrome } from '@/client/hooks/ui/window-chrome';
import { installAuthFetchBridge, primeAuthState } from '@/client/hooks/ui/auth';
import { installPluginRuntime } from '@/client/lib/plugins/runtime';
import { installUiKit } from '@/client/lib/plugins/kit';
import { installScrollbarActivity } from '@/client/lib/scrollbar-activity';
import { installBackDispatcher, installBackGestureDispatcher } from '@/client/lib/native/back';
import { installPalettePublisher } from '@/client/lib/native/palette';
import { installShellTransport } from '@/client/lib/shell/transport';
import { applyTitlebarInset } from '@/client/hooks/ui/titlebar-inset';
import { installResumeDispatcher } from '@/client/lib/native/resume';
import { syncNativeNotificationWatch } from '@/client/lib/notifications/watch';
import { readNotificationGrant } from '@/client/lib/notifications/os';
import { installOpenSessionDispatcher } from '@/client/lib/native/open-session';
import { installFileLaunchHandler } from '@/client/lib/launch/file-handlers';
import { installOpenPaths } from '@/client/lib/native/open-paths';
import { installCommandRunner } from '@/client/lib/native/run-command';
import { installDeviceFiles } from '@/client/lib/launch/device-files';
import { restoreLastOpenedSession } from '@/client/hooks/shell/last-opened-session';

import '@/client/tailwind.css';
import '@/client/glass.css';
import '@/client/borders.css';
import '@/client/floating.css';
import '@/shared/lib/markdown/katex-fonts.css';
import '@/shared/lib/markdown/fira-code-fonts.css';
import '@/shared/lib/fonts/nerd-symbols.css';

const root = document.getElementById('app');
const bootstrap = window.__OMP_BOOTSTRAP__;

// Both before the first render: the auth state decides whether the app or the
// login screen is mounted, and the fetch bridge must be in place before any
// hook issues a request, or a 401 during startup would go unnoticed.
primeAuthState(
  bootstrap?.authenticated,
  bootstrap?.authEnabled === true,
  bootstrap?.account ?? null,
  bootstrap?.accountCount ?? 1,
  bootstrap?.accounts ?? [],
);
installAuthFetchBridge();

primeKabmoSettings(bootstrap?.appSettings);
// User palettes join the catalog BEFORE anything resolves a theme id: the SSR
// shell already painted one in the first frame, and `initDocumentTheme` below
// rewrites that same block from this table.
registerCustomThemes(sanitizeCustomThemes(bootstrap?.customThemes ?? readKabmoSetting('customThemes')));

// The chat column's width, before the first render: the boot payload is what
// `readKabmoSetting` answers from, so a user on `compact` would otherwise see
// the default column for one frame and watch it snap narrower. Same reason
// `initDocumentTheme` below is here rather than in a hook — the timeline is a
// lazily mounted subtree, and a hook would not run until it mounted.
initChatWidthMode();

// The surface material, the hairline set and the brand-mark paint, also before
// the first render: a glass install that painted the opaque shell first would
// swap every panel one frame later, a borderless install would paint every
// separator and then erase it, and a colour install would draw ink marks and
// then repaint them. All three write an attribute CSS reads — no event, no
// re-render.
initSurfaceStyle();
initBorderStyle();
initChromeStyle();
initMobileChromeStyle();
initIconStyle();

// BEFORE the theme init, which writes the chrome meta: a phone that repainted
// it from the module default would flash the desktop's color for a frame. The
// server's two facts (user agent, authentication) are baked into the document,
// so they are seeded rather than re-derived here.
primeWindowChrome({
  isMobile: bootstrap?.initialIsMobile ?? false,
  authRequired: bootstrap?.authenticated === false,
});

// The catalog stylesheet and both theme attributes, before the first render:
// the server writes them into the shell, so this only repairs a document served
// by an older build.
initDocumentTheme();
initDocumentLocale();

// Both BEFORE the first render, and in this order: a plugin bundle reads the
// runtime the moment it is imported, and the UI kit reads the services its
// components call. Neither can wait for a panel to open, because the registry
// read starts the imports as soon as the layout mounts.
installPluginRuntime();
installUiKit();

// One document-level capture listener serves every scroll container, including
// the ones mounted later — which is why this is a boot-time install and not a
// hook. Before the first render so the first scroll of a restored session is
// already covered.
installScrollbarActivity();

// The native shell asks `window.__kabmoBack()` before walking WebView history.
// Installed before the first render for the same reason the listener above is:
// a back press during hydration must find the dispatcher, not `undefined`.
installBackDispatcher();
// The same shell's predictive-back stream (Android 14+), installed beside the
// press delegate so an edge gesture that starts before hydration is not lost.
installBackGestureDispatcher();

// A native shell's launch overlay is drawn before this page exists, so the
// palette has to cross to it as VALUES. It asks here (`__kabmoPalette()`), and
// each shell keeps the answer for its next cold start — the launch where
// nothing is running to ask. Installed before the first render because a shell
// asks on the load it is hiding, not on a later interaction.
installPalettePublisher();

// A phone's shell exposes its own transport (`window.kabmoHost` on Android,
// `window.webkit.messageHandlers.kabmo` on iOS) and cannot inject script before
// the page — so the console adapts it into `__kabmoCall` here, before the first
// render, which is what makes the header's server control appear on the first
// paint instead of after a round trip. A no-op in a browser and in the three
// desktop shells, which install `__kabmoCall` themselves.
installShellTransport();

// The native shell floats its own window controls over the page's left edge.
// A flat header only has to pad its content past them; a floating chrome card
// has to START there, or its paper and border are painted under the buttons.
// The width is published as a document property for `floating.css`, before the
// first render so a floating install never draws the card under the lights.
applyTitlebarInset();

// The native shell calls `window.__kabmoResume()` when its app returns to the
// foreground. A backgrounded Android WebView fires no `visibilitychange` and
// gets no `close` for a socket the server reaped, so the shell's own lifecycle
// is the only reliable resume signal there — see `shared/lib/realtime/resume.ts`
// for the watchdog that covers the case no event arrives at all.
installResumeDispatcher();

// A phone shell keeps its own connection to the server's notification stream
// while the console is closed, because a backgrounded WebView is frozen and
// cannot post a banner. It needs the console's own switches to know whether to
// watch at all, and this is the only moment a page is guaranteed to exist.
syncNativeNotificationWatch();

// The platform's grant decides whether the page keeps its own chime when a shell
// posts a banner (a DENIED grant means the system drops the banner, sound
// included). Read it at boot, before the first event can arrive, and let the
// Notifications page refresh it when the user comes back from system settings.
void readNotificationGrant();

// A file the OS handed to Kabmo (PWA File Handling) arrives as a
// `FileSystemFileHandle` on `launchQueue`, and the consumer must be installed
// before the first render: launches that happened before the script ran are
// QUEUED, and reading one is what makes a cold start from a double-clicked file
// work. A no-op on a browser without the API (Firefox, Safari), which is why it
// is safe to call unconditionally.
installFileLaunchHandler((result) => {
  if (!result.ok) console.warn(`[kabmo] ${result.message}`);
});

// A native shell calls `window.__kabmoOpenSession(id)` when the user clicks a
// system notification. Installed before the first render for the same reason as
// the other native hooks: a click on a cold start can land before hydration.
installOpenSessionDispatcher();

// A file the OS handed to a DESKTOP shell — a double-click in Finder, "Open
// With → Kabmo", a drop on the Dock icon — arrives as a PATH, which no browser
// API can see. The shell injects the launch batch before this script and calls
// `window.__kabmoOpenPaths` for a file opened while the app runs; both end in
// `POST /api/fs/grant` (the file is usually outside every workspace) and then a
// tab. Installed before the first render so a launch that beat hydration is
// drained by the same tick that registers the opener.
installOpenPaths();

// A native menu row can only report a click; the command it names lives in the
// page's catalog. The shell calls `window.__kabmoRunCommand(id)` and this is the
// transport — installed before the first render for the same reason as the other
// native hooks: a row pressed during hydration must find the runner, not
// `undefined`. The row carries NO key equivalent, so the page's own dispatcher
// keeps every chord (and the user's overrides) intact.
installCommandRunner();

// A document the PHONE handed over — picked in the Files app, or "Open with →
// Kabmo" from Gmail — arrives as BYTES, not a path: the console may be on
// another machine, so it could never read the file itself. The shell announces
// each file and streams its base64 (`__kabmoOpenFiles` / `__kabmoOpenChunk`),
// and the tab is device-backed: it renders and is read-only. Installed before
// the first render for the same reason as the path receiver above — a launch
// that beat hydration must still open its tab.
installDeviceFiles();

// Fire-and-forget: warms the Shiki highlighter in parallel with hydration.
// Once the eager grammars land, each is tokenized once on a tiny sample during
// idle time — loading a grammar is not compiling it, and the compile used to be
// paid inside the first tool card the reader expanded.
void bootSyntax().then(() => warmSyntaxTokenizers());

if (root) {
  // BEFORE hydration: a shell relaunch with no query in the URL resumes the
  // session this console opened last, so the first render already names it.
  // After `installShellTransport`, which is what lets a phone identify itself,
  // and before `hydrate`, so no component ever paints the empty workspace on
  // the way to the restored chat.
  restoreLastOpenedSession(bootstrap?.lastOpenedSessionId);
  hydrate(
    <App
      initialIsMobile={bootstrap?.initialIsMobile}
      production={bootstrap?.production}
      appSettings={bootstrap?.appSettings}
    />,
    root,
  );
}
