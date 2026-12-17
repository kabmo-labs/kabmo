/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Reading a harness's newest release tag from GitHub's `/releases/latest`
 * redirect. The cases pin the URL, the tag extraction, and the rule that every
 * failure is a null rather than a throw.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { fetchGithubLatestVersion } from '@/server/lib/updates/github-release';

const originalFetch = Bun.fetch;

describe('fetchGithubLatestVersion', () => {
  let urls: string[] = [];
  let response: Response | Error = new Response(null, { status: 200 });

  beforeEach(() => {
    urls = [];
    response = new Response(null, { status: 200 });
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      if (response instanceof Error) throw response;
      return response;
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test('reads the tag from the /releases/latest redirect and drops a v prefix', async () => {
    response = new Response(null, {
      status: 302,
      headers: { location: 'https://github.com/anomalyco/opencode/releases/tag/v2.6.0' },
    });
    expect(await fetchGithubLatestVersion('anomalyco/opencode')).toBe('2.6.0');
    expect(urls).toEqual(['https://github.com/anomalyco/opencode/releases/latest']);
  });

  test('keeps an unprefixed tag as published', async () => {
    response = new Response(null, {
      status: 302,
      headers: { location: 'https://github.com/google-antigravity/antigravity-cli/releases/tag/1.5.32' },
    });
    expect(await fetchGithubLatestVersion('google-antigravity/antigravity-cli')).toBe('1.5.32');
  });

  test('no redirect location and a non-tag location are both null', async () => {
    response = new Response('limited', { status: 429 });
    expect(await fetchGithubLatestVersion('anomalyco/opencode')).toBeNull();

    response = new Response(null, {
      status: 302,
      headers: { location: 'https://github.com/anomalyco/opencode/releases' },
    });
    expect(await fetchGithubLatestVersion('anomalyco/opencode')).toBeNull();
  });

  test('a network failure is null, never a throw', async () => {
    response = new Error('offline');
    expect(await fetchGithubLatestVersion('anomalyco/opencode')).toBeNull();
  });
});
