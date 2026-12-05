/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** Paths that never require a session, because they are the way in. */

/**
 * The login screen's path. One constant because three places depend on it: it
 * is public (the way in), it is where an unauthenticated document request is
 * sent, and it is where a signed-in visitor must NOT stay.
 */
export const LOGIN_PATH = '/login';

const PUBLIC_EXACT: Record<string, true> = {
  '/api/health': true,
  // The native shells' own update check. Android and iOS ask these from NATIVE
  // code, which carries no WebView cookie — and the button exists precisely for
  // a shell too stale to load the console.
  '/api/updates/android': true,
  '/api/updates/ios': true,
  '/api/auth/state': true,
  '/api/auth/login': true,
  '/api/auth/logout': true,
  // A device redeeming a pairing code has no cookie yet — the one-time secret
  // in the code IS its credential. Minting a code stays gated.
  '/api/connect/pair/claim': true,
  // The page a phone's camera opens. It carries no session and no data.
  '/pair': true,
  [LOGIN_PATH]: true,
  '/robots.txt': true,
  '/sw.js': true,
  '/manifest.webmanifest': true,
  '/favicon.ico': true,
  '/fonts.css': true,
  '/_shell': true,
};

/**
 * Prefixes whose contents are the app itself: bundle, styles, fonts, icons.
 *
 * Each ends at a real separator. A bare `/icon` would also exempt
 * `/icons-secret`, and a public prefix that matches more than it names is an
 * open door that nothing reports.
 */
const PUBLIC_PREFIXES = [
  '/_bun/',
  '/_dev-assets/',
  '/fonts/',
  '/static/',
  '/.well-known/',
  '/icon.',
  '/icon-',
  '/apple-touch-icon.',
  '/apple-touch-icon-',
  // The generated palette + icon-paint sheet is the login screen's styling.
  '/theme-',
];

/** True when `pathname` is reachable without a session. */
export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT[pathname]) return true;
  for (const prefix of PUBLIC_PREFIXES) {
    if (pathname.startsWith(prefix)) return true;
  }
  return false;
}
