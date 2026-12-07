/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The response envelope around the generated HTML shell, and the page that
 * stands in for it when the bundle cannot be rendered.
 *
 * Split out of `plugins/ssr.ts` because every one of these facts is used by the
 * document response itself rather than by the route's dispatch: the cache rule,
 * the no-index header and the escaped failure page. A route file that carries
 * them crosses the 350-line ceiling for reasons that have nothing to do with
 * routing.
 */

/** HTML-escape a string for interpolation into the failure page's `<pre>`. */
export function escapeHtmlText(value: string): string {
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
export function shellUnavailableResponse(reason: string): Response {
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

export const HTML_HEADERS = {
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
export const ROBOTS_TXT = 'User-agent: *\nDisallow: /\n';