/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  HTML_HEADERS,
  escapeHtmlText,
  shellUnavailableResponse,
} from '@/server/lib/assets/shell-response.server';

describe('the shell failure page', () => {
  test('escapes the build reason instead of letting its source end the page', async () => {
    const response = shellUnavailableResponse('const a = "<div>" & 1');
    expect(response.status).toBe(503);
    const body = await response.text();
    expect(body).toContain('Shell not available');
    // Every `<` in the reason would open a tag; the escaped form cannot.
    expect(body).not.toContain('<div>');
    expect(body).toContain('&lt;div&gt;');
    expect(body).toContain('&amp;');
  });

  test('carries the document envelope the shell itself uses', () => {
    const response = shellUnavailableResponse('boom');
    expect(response.headers.get('content-type')).toBe(HTML_HEADERS['content-type']);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });
});

describe('escaping', () => {
  test('escapes quote characters as well as tag brackets', () => {
    expect(escapeHtmlText(`a "b" <c> & d`)).toBe('a &quot;b&quot; &lt;c&gt; &amp; d');
  });
});