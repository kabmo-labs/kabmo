/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The newest release tag of a GitHub repository, for harnesses that publish
 * outside npm (antigravity, OpenCode 2, jcode).
 *
 * `/releases/latest` answers a 302 whose Location is `/releases/tag/<tag>`;
 * reading the redirect avoids the API's unauthenticated rate limit. Never
 * throws: a failed read is `null`, and the caller words that as no number.
 */

const TIMEOUT_MS = 10_000;

export async function fetchGithubLatestVersion(repo: string): Promise<string | null> {
  try {
    const response = await fetch(`https://github.com/${repo}/releases/latest`, {
      redirect: 'manual',
      headers: { 'User-Agent': 'kabmo' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const location = response.headers.get('location');
    if (!location) return null;
    const match = /\/releases\/tag\/([^/?#]+)/.exec(location);
    if (!match) return null;
    const tag = decodeURIComponent(match[1] as string).replace(/^v/i, '');
    return tag.length > 0 ? tag : null;
  } catch {
    return null;
  }
}
