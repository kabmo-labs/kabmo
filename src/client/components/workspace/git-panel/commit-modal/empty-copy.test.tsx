/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * An empty graph is not "no commits in this branch": graph reads every branch,
 * remote and tag, so its empty state must not name a single branch.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { GitCommitModal } from '@/client/components/workspace/git-panel/commit-modal';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event'] as const;
const STUBS = ['ResizeObserver', 'IntersectionObserver', 'requestAnimationFrame', 'cancelAnimationFrame'] as const;
const saved: Partial<Record<string, unknown>> = {};

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of [...DOM_GLOBALS, ...STUBS]) saved[key] = target[key];
  for (const key of DOM_GLOBALS) target[key] = (win as unknown as Record<string, unknown>)[key];
  target.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  target.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  target.requestAnimationFrame = () => 0;
  target.cancelAnimationFrame = () => {};
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of [...DOM_GLOBALS, ...STUBS]) {
    if (saved[key] === undefined) delete target[key];
    else target[key] = saved[key];
  }
});

describe('commit modal empty state copy', () => {
  test('graph says no commits across refs, history names the branch', async () => {
    for (const [title, expected] of [
      ['Git Graph', 'No commits across branches, remotes, or tags.'],
      ['Commit History', 'No commits in this branch.'],
    ] as const) {
      const container = document.createElement('div');
      document.body.appendChild(container);
      await act(async () => {
        render(h(GitCommitModal, {
          output: { title, data: [], hasMore: false, total: 0 },
          onClose: () => {},
        }), container);
      });
      expect(container.textContent).toContain(expected);
      render(null, container);
      container.remove();
    }
  });
});
