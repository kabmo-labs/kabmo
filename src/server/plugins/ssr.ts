import { Elysia } from 'elysia';
import { getDb } from '@/server/db.server';
import { authenticatedAccount, isAuthEnabled, isAuthenticatedRequest } from '@/server/lib/auth/guard';
import { accountCount, publicAccounts } from '@kabmo-labs/kabmo-auth/server/accounts';
import { tryServeStatic } from '@/server/plugins/static';
import { maybeCompress } from '@/server/plugins/compress';
import { renderShell, SHELL_MARKER } from '@/server/plugins/shell.server';
import {
  DEV_ASSETS_ENABLED,
  devAssetUpstreamPath,
  rewriteDevAssetUrls,
  serveDevAsset,
} from '@/server/lib/assets/dev-assets.server';
import { listenerFetchOptions, listenerUrl } from '@/server/lib/lifecycle/listener';
import { FONT_STYLESHEET_ROUTE } from '@/server/lib/assets/font-css.server';
import {
  THEMED_MANIFEST_ROUTE,
  firstFrameStyle,
  manifestSource,
  rewriteManifestLink,
  themedManifest,
} from '@/server/lib/assets/theme-shell.server';
import { readSettingsBlob } from '@/shared/lib/settings/keys';
import { registerCustomThemes, resolveTheme } from '@/shared/lib/theme/catalog';
import { FIRST_FRAME_STYLE_ELEMENT_ID } from '@/shared/lib/theme/first-frame';
import { applyShellDocumentFacts } from '@/server/lib/assets/shell-attributes.server';
import { splitShellSettings } from '@/server/lib/assets/shell-settings.server';
import { SURFACE_STYLE_SETTING_KEY } from '@/shared/lib/theme/surface-style';
import { BORDER_STYLE_SETTING_KEY } from '@/shared/lib/theme/border-style';
import { CHROME_STYLE_SETTING_KEY, MOBILE_CHROME_STYLE_SETTING_KEY } from '@/shared/lib/theme/chrome-style';
import { ICON_STYLE_SETTING_KEY } from '@/shared/lib/theme/icon-style';
import { windowChromeColor } from '@/shared/lib/theme/chrome';
import { THEME_CSS_ROUTE, customThemeStyleElement, serveThemeCss } from '@/server/lib/assets/theme-css.server';
import { THEME_CSS_LINK_ATTRIBUTE } from '@/shared/lib/theme/css';
import { customThemesFromSettings } from '@/shared/lib/theme/custom';
import { isAndroidDevice, shellVersion } from '@/shared/lib/updates/shell-ua';
import { lastOpenedSession } from '@/server/lib/sessions/last-opened.server';
import { resolveClientIdentity } from '@/server/lib/sessions/last-opened-client.server';

/** HTML-escape a string for interpolation into the failure page's `<pre>`. */
function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Actionable message instead of a bare 500 when the shell cannot be rendered.
 *
 * The shell is a Bun HTML route now, not a file on disk, so "not found" is no
 * longer the failure mode — a bundle error is, and Bun renders its own error
 * page for that, with the file and line locked inside a payload only the
 * browser can decode. `plugins/shell.server.ts` rebuilds the entrypoint to get
 * those facts in readable form and passes them here as the reason, so this page
 * names the edit that broke the bundle rather than the status it produced.
 */
function shellUnavailableResponse(reason: string): Response {
  // Escaped, not interpolated raw: the reason carries the failed build's own
  // source lines, which are arbitrary code — a `<` in one would otherwise
  // truncate the page at the first tag.
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>Kabmo</title>
<body style="font:14px/1.6 ui-monospace,monospace;padding:2rem">
<h1 style="font-size:1.1rem">Shell not available</h1>
<p>The server could not render its HTML shell.</p>
<pre style="background:#f4f1ea;padding:1rem;border-radius:6px">${escapeHtmlText(reason)}</pre>
</body>`,
    { status: 503, headers: HTML_HEADERS },
  );
}

async function readSettings(): Promise<Record<string, unknown>> {
  try {
    const db = await getDb();
    const rows = await db.all<{ key: string; value: string }>('SELECT * FROM app_settings');
    const settings: Record<string, unknown> = {};
    for (const row of rows) {
      try {
        settings[row.key] = JSON.parse(row.value);
      } catch {
        settings[row.key] = row.value;
      }
    }
    return settings;
  } catch {
    return {};
  }
}

const MOBILE_UA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|CriOS/i;

/**
 * The stored theme id from an `app_settings` map.
 *
 * The manifest route and the shell both need it, and `readSettingsBlob` returns
 * a plain record whose values are `unknown` — a boundary read, so it narrows
 * rather than asserts: a row that is not a string is "no stored theme", which
 * resolves to the shipped default.
 */
function storedThemeId(settings: Record<string, unknown>): string | undefined {
  const theme = readSettingsBlob(settings).theme;
  return typeof theme === 'string' && theme.length > 0 ? theme : undefined;
}


/**
 * The HTML shell is generated per request, so its cacheability is declared
 * rather than left to the browser's heuristics.
 *
 * It is not a static file: the theme and the bootstrap settings are injected on
 * every request, and its only link to the bundle is a content hash inside the
 * markup. A copy that outlives its build does not merely go stale — it points at
 * an asset hash the build no longer emits, leaving the page running previous
 * code with nothing in the response to signal it.
 *
 * Chrome does not currently cache it: the response carries no `Cache-Control`,
 * `Last-Modified` or `ETag`, so there is no freshness to heuristically derive
 * and every navigation re-fetches (measured: a second load of the shell reported
 * the full 41 KB `transferSize`). That is the behaviour this header makes
 * explicit — the day a validator is added for the template, heuristic caching
 * would start and nothing else here would prevent it.
 *
 * `no-store` rather than `no-cache`: with no validator there is nothing to
 * revalidate against, so a stored copy is never usable.
 */
const SHELL_CACHE = 'no-store';

const HTML_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': SHELL_CACHE,
  // The shell is served to anyone — it has to be, since it renders the login
  // screen — so a crawler that finds a password-protected instance would index
  // its title and structure. `/robots.txt` states the intent; this header is
  // what actually enforces it, because robots.txt is advisory and only read by
  // crawlers that choose to.
  'x-robots-tag': 'noindex, nofollow',
} as const;

/** `/robots.txt` — the explicit half of the no-index rule above. */
const ROBOTS_TXT = 'User-agent: *\nDisallow: /\n';

export const ssrRoutes = new Elysia({ name: 'ssr' }).get('*', async ({ request }) => {
  const pathname = new URL(request.url).pathname;

  if (pathname === '/robots.txt') {
    return new Response(ROBOTS_TXT, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
    });
  }

  if (pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'Not found' }), {
      status: 404,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }

  // The dev asset proxy, before the static lookup: its prefix is this server's
  // own, and Bun's table never sees it. See `lib/assets/dev-assets.server`.
  if (DEV_ASSETS_ENABLED && devAssetUpstreamPath(pathname)) {
    const base = listenerUrl();
    if (base) {
      // The fetch options ride along for the same reason `renderShell` needs
      // them: under `--tls` this is an HTTPS request to the server's own
      // self-signed listener.
      const proxied = await serveDevAsset(request, pathname, base, listenerFetchOptions());
      if (proxied) return proxied;
    }
  }

  // The manifest, with THIS request's palette baked in. It is read by the
  // browser before any of this app's code runs — that is what its colours are
  // for — so it cannot be the bundled copy whose body no route can vary.
  if (pathname === THEMED_MANIFEST_ROUTE) {
    const source = await manifestSource();
    if (!source) return new Response('Not found', { status: 404 });
    // The manifest's colours are presentation, so they follow the stored theme
    // for an unauthenticated visitor too — the login screen is what that
    // visitor sees, and the install's splash must not disagree with it.
    const manifestSettings = await readSettings();
    // A custom palette is settings data, so the manifest's colours resolve
    // through the same table the shell registers below.
    registerCustomThemes(customThemesFromSettings(manifestSettings));
    return new Response(themedManifest(source, resolveTheme(storedThemeId(manifestSettings))), {
      headers: { 'content-type': 'application/manifest+json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  // The generated palette + icon-paint sheet. Content-hashed and immutable, so
  // it is fetched once per build instead of riding in every document.
  if (pathname === THEME_CSS_ROUTE) return serveThemeCss(request);

  const asset = await tryServeStatic(pathname, request);
  if (asset) return asset;
  // An unauthenticated visitor still gets the shell — it IS the login screen —
  // but not the settings map. `appSettings` carries the provider registry and
  // every stored preference, and publishing it to whoever can reach the port
  // would hand out exactly what the password protects. The client answers "is
  // auth required" from `/api/auth/state` and renders the login screen without
  // it.
  //
  // The stored settings are still READ for both audiences: the palette, the
  // surface material and the icon tone are presentation, and the login screen
  // has to paint the theme the install chose. Only the published map is gated
  // (`splitShellSettings`).
  const authenticated = isAuthenticatedRequest(request);
  const { presentation: settings, published: publishedSettings } = splitShellSettings(
    await readSettings(),
    authenticated,
  );
  // Both blobs, legacy beneath: an install that predates the rename still has
  // its theme in the old row, and the SSR shell is what paints the first frame.
  // Resolved through the catalog: an id this build no longer ships (a
  // downgrade, the retired `noir` alias) renders the default palette instead of
  // an unstyled page.
  // Register before resolving: a saved custom palette must paint the first
  // frame, not fall back to the shipped default. The same list travels to the
  // client even when the rest of the settings are gated.
  const customThemes = customThemesFromSettings(settings);
  registerCustomThemes(customThemes);
  const theme = resolveTheme(storedThemeId(settings));
  const userAgent = request.headers.get('user-agent') ?? '';
  const initialIsMobile = MOBILE_UA.test(userAgent);
  // Which shell is asking, and which build of it. Read HERE because the shell
  // is rendered per request and the client's download control needs the answer
  // before its first paint: a fetch after hydration would draw the button late,
  // or draw it and then remove it.
  //
  // `isAndroid` is the wider fact and it exists for the Android INSTALL offer: a
  // reader on Chrome or Brave for Android carries no shell token, and "not the
  // app" alone cannot tell them from a desktop where an APK is useless. There is
  // no `isIos`: an IPA cannot be installed from a browser, so only an installed
  // iOS shell is ever offered an update.
  const androidVersion = shellVersion(userAgent, 'android');
  const iosVersion = shellVersion(userAgent, 'ios');
  const isAndroid = isAndroidDevice(userAgent);
  // The session THIS install would restore, resolved BEFORE the page exists so
  // the client can select it in its first render. The id is per WebView/app
  // cookie jar, so a phone and a desktop never overwrite each other. Validated
  // here rather than by the page: a stale id must not become a launch into a
  // 404. Skipped for an unauthenticated request — the client shows the login
  // screen and has no workspace to restore into.
  const clientIdentity = resolveClientIdentity(request);
  const lastOpenedSessionId = authenticated
    ? await lastOpenedSession(clientIdentity.clientId).catch((error: unknown) => {
        // The record is what makes a relaunch resume; failing to read it must
        // leave the landing, never take the whole document down.
        console.warn('[ssr] last-opened session read failed:', error);
        return null;
      })
    : null;

  const rendered = await renderShell();
  if (!rendered.ok) return shellUnavailableResponse(rendered.reason);

  // `production` is the same predicate the dev-asset proxy runs on
  // (`NODE_ENV !== 'production'`), so the client's dev-only chrome and the
  // server's dev-only asset route can never disagree about which build this is.
  // `authEnabled` travels beside `authenticated` because they answer different
  // questions: "this browser has a session" versus "there is a session to have".
  // A Kabmo running open answers `authenticated: true` for every visitor, so
  // the navbar cannot use it to decide whether a sign-out control applies.
  const account = authenticated && isAuthEnabled() ? authenticatedAccount(request) : null;
  const bootstrap = JSON.stringify({
    initialIsMobile,
    shellVersion: androidVersion,
    iosShellVersion: iosVersion,
    isAndroid,
    authenticated,
    authEnabled: isAuthEnabled(),
    account: account ? { id: account.id, name: account.name, role: account.role } : null,
    accountCount: isAuthEnabled() ? accountCount() : 1,
    // The switcher's roster. The login screen already exposes these names to an
    // unauthenticated visitor, so a signed-in page carrying them leaks nothing
    // new — and it saves the switcher a request every time it opens.
    accounts: isAuthEnabled() ? publicAccounts() : [],
    production: !DEV_ASSETS_ENABLED,
    lastOpenedSessionId,
    appSettings: publishedSettings,
    customThemes,
  }).replace(/</g, '\\u003c');
  // The template's own `<meta name="theme-color">` is REWRITTEN, not joined by
  // a second tag: with both present Chrome reads the first one, so an appended
  // tag would leave a dark theme painting light browser chrome.
  // The palette and icon-paint sheets are generated from TS tables, so the
  // bundler cannot carry them — but they are fixed for the life of a build, so
  // they are a content-hashed, immutable stylesheet rather than 182 KB of
  // inline `<style>` in every `no-store` document. `data-theme-css` is what the
  // client's repair path looks for before injecting its own copy.
  const themeLink = `<link rel="stylesheet" href="${THEME_CSS_ROUTE}" ${THEME_CSS_LINK_ATTRIBUTE}>`;
  // The immutable sheet carries built-ins only. A custom palette's block rides
  // beside it, after it, so the first frame is already the user's colours.
  const customTheme = customThemeStyleElement(theme);
  // The frame the browser paints BEFORE the bundle's stylesheet lands: the UA's
  // own canvas is white, and on a dark install that is a measured white flash
  // for the length of the CSS request. The palette's ground is the only correct
  // answer, and it has to be inline because nothing else has loaded.
  const firstFrame = `<style id="${FIRST_FRAME_STYLE_ELEMENT_ID}">${firstFrameStyle(theme)}</style>`;
  // The chrome color has to match the surface at the TOP of the window, which
  // is per-layout (`shared/lib/theme/chrome.ts`); this request already knows the
  // two facts behind it. The login screen is the shell too, and paints canvas.
  const chrome = windowChromeColor(theme, { isMobile: initialIsMobile, authRequired: !authenticated });
  // The font faces are a stylesheet the bundler cannot carry: Bun resolves every
  // local `url()` in CSS, so a bundled face is either base64 or an absolute
  // filesystem path. `lib/bundler/css.ts` strips the blocks out of the bundle
  // and `lib/assets/font-css.server.ts` re-declares them on the route below,
  // which is why the link is injected here — a `<link href="/fonts.css">` in
  // index.html would be resolved by the HTML loader and fail the same way.
  const fontLink = `<link rel="stylesheet" href="${FONT_STYLESHEET_ROUTE}">`;

  // Bun's dev asset URLs move to this server's prefix so the proxy above can add
  // the caching headers Bun omits. Rewritten BEFORE the bootstrap is injected,
  // so a `/_bun/` string inside the settings payload is left alone.
  const served = DEV_ASSETS_ENABLED ? rewriteDevAssetUrls(rendered.html) : rendered.html;
  // The manifest's own colours are read before this app's code runs, so the
  // bundled copy (which no route can vary) is replaced by the themed route.
  const shellHtml = rewriteManifestLink(served);

  const document = new Response(
    applyShellDocumentFacts(shellHtml, {
      palette: theme,
      // The presentation styles are read from the same blob as the palette,
      // so the FIRST frame is already the material, the hairline set and the
      // paint the user chose: without this a glass install paints one opaque
      // frame and swaps, and a borderless one paints every separator first.
      surfaceStyle: readSettingsBlob(settings)[SURFACE_STYLE_SETTING_KEY],
      borderStyle: readSettingsBlob(settings)[BORDER_STYLE_SETTING_KEY],
      chromeStyle: readSettingsBlob(settings)[CHROME_STYLE_SETTING_KEY],
      mobileChromeStyle: readSettingsBlob(settings)[MOBILE_CHROME_STYLE_SETTING_KEY],
      iconStyle: readSettingsBlob(settings)[ICON_STYLE_SETTING_KEY],
      chromeColor: chrome,
    })
      .replace('<!--app-head-->', firstFrame + themeLink + customTheme + fontLink)
      .replace(SHELL_MARKER, `<script>window.__OMP_BOOTSTRAP__=${bootstrap}</script>`),
    { headers: HTML_HEADERS },
  );
  // The FIRST document a shell/webview ever loads is where its client id is
  // minted. Every later request (the recorder's POST included) carries it, so
  // the last-opened row belongs to this install and not to the server.
  if (clientIdentity.setCookie) document.headers.append('set-cookie', clientIdentity.setCookie);

  return maybeCompress(
    document,
    // 24 KB of markup the browser can never store (`no-store`), so every
    // navigation pays for it again — compressed, it is about a fifth of that.
    // `maybeCompress` adds the `Vary` this response needs for the same reason
    // the static route does.
    request.headers.get('accept-encoding'),
  );
});
