/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { renderSnippet, renderSnippetStrict, snippetInputs } from '@/shared/lib/chat/snippets/template';

describe('snippet template', () => {
  test('renders built-in variables and leaves unknown tokens literal', () => {
    const result = renderSnippet('Review {{file}} in {{workspace}} on {{branch}} ({{unknown}})', {
      file: 'src/a.ts',
      workspace: '/repo',
      branch: 'main',
    });
    expect(result.text).toBe('Review src/a.ts in /repo on main ({{unknown}})');
    expect(result.missing).toEqual([]);
  });

  test('a missing selection or input stays literal and is reported', () => {
    const body = 'Diff {{selection}} for {{input:goal}}';
    expect(snippetInputs(body)).toEqual(['goal']);
    const result = renderSnippet(body, { selection: '   ', inputs: {} });
    expect(result.text).toBe(body);
    expect(result.missing).toEqual(['{{selection}}', '{{input:goal}}']);
    expect(renderSnippetStrict(body, { selection: '', inputs: { goal: 'x' } })).toEqual({
      ok: false,
      missing: ['{{selection}}'],
    });
  });

  test('renders provided inputs and a supplied date', () => {
    expect(renderSnippet('{{date}} — {{input:target}}', { date: '2026-12-17', inputs: { target: 'tests' } })).toEqual({
      text: '2026-12-17 — tests',
      missing: [],
    });
  });

  test('code fences with braces are untouched', () => {
    const body = '```json\n{"a":1}\n```\n{{file}}';
    expect(renderSnippet(body, { file: 'x.ts' }).text).toContain('{"a":1}');
  });
});
