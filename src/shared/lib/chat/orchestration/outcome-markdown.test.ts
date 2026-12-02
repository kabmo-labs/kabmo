/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A child outcome becomes the text a `SystemNotice` renders.
 *
 * The first line is load-bearing: it is the only thing a collapsed notice
 * shows, so it must name the worker and the verdict. The rest is Markdown
 * because a completed worker's final message is already Markdown.
 */

import { describe, expect, test } from 'bun:test';
import { renderChildOutcomeNotice } from '@kabmo-labs/kabmo-app-contracts/notice';
import { childOutcomeMarkdown } from '@/shared/lib/chat/orchestration/outcome-markdown';

describe('childOutcomeMarkdown', () => {
  test('a completed worker keeps its report as the body', () => {
    const text = childOutcomeMarkdown(
      renderChildOutcomeNotice([
        { sessionId: 'c1', title: 'audit-auth', status: 'completed', output: '**Found** two bypasses.' },
      ]),
    );
    const [headline] = text.split('\n');
    expect(headline).toBe('audit-auth — Completed');
    expect(text).toContain('**Session** `c1`');
    expect(text).toContain('**Found** two bypasses.');
  });

  test('a failed worker carries its reason on the collapsed line', () => {
    const text = childOutcomeMarkdown(
      renderChildOutcomeNotice([
        { sessionId: 'c1', status: 'failed', failure: '400 The model is unavailable.' },
      ]),
    );
    expect(text.split('\n')[0]).toBe('c1 — Failed: 400 The model is unavailable.');
  });

  test('a coalesced batch reports the count and each worker', () => {
    const text = childOutcomeMarkdown(
      renderChildOutcomeNotice([
        { sessionId: 'c1', title: 'audit-auth', status: 'completed', output: 'done' },
        { sessionId: 'c2', title: 'write-tests', status: 'failed', failure: 'quota' },
      ]),
    );
    const lines = text.split('\n');
    expect(lines[0]).toBe('2 workers · 1 failed');
    expect(text).toContain('### audit-auth — Completed');
    expect(text).toContain('### write-tests — Failed: quota');
    expect(text).toContain('---');
  });

  test('an empty body is not rendered as a blank card', () => {
    expect(childOutcomeMarkdown('')).toBe('No outcome recorded.');
  });
});
