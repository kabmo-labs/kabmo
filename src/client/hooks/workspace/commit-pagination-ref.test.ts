/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Load-more must stay inside the page's selected ref: sending a second page
 * without the ref mixes branch histories.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { useCommitPagination } from '@/client/hooks/workspace/commit-pagination';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { COMMIT_PAGE_SIZE } from '@/shared/lib/fs/commit-page';
import type { CommitHistoryPage } from '@kabmo-labs/kabmo-app-contracts/git';

const fields: Array<Record<string, string>> = [];
const nativeFetch = Bun.fetch;
let container: HTMLElement;
let output: CommitHistoryPage | null = null;
let isGraphMode = false;
let ref: string | undefined;
let handleLoadMore: (() => Promise<void>) | undefined;

const rows = Array.from({ length: COMMIT_PAGE_SIZE }, (_, i) => ({
  hash: `a${i}`, shortHash: `a${i}`, message: `m${i}`, author: 'a', date: '', parents: [],
}));

function Probe() {
  const page = useCommitPagination({ output, isGraphMode, ref, rootPath: '/ws', activeRepo: 'app' });
  handleLoadMore = page.handleLoadMore;
  return null;
}

async function show(next: CommitHistoryPage, graph = false, selected?: string) {
  output = next;
  isGraphMode = graph;
  ref = selected;
  await act(async () => {
    render(h(Probe, {}), container);
  });
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  container = document.createElement('div');
  document.body.appendChild(container);
  (globalThis as unknown as Record<string, unknown>).fetch = ((_input: unknown, init?: RequestInit) => {
    const body: Record<string, string> = {};
    if (init?.body instanceof FormData) for (const [key, value] of init.body.entries()) body[key] = String(value);
    fields.push(body);
    return Promise.resolve(new Response(JSON.stringify({ success: true, data: [], hasMore: false }), {
      status: 200, headers: { 'content-type': 'application/json' },
    }));
  }) as unknown as typeof fetch;
});

afterEach(() => {
  fields.length = 0;
});

afterAll(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
  (globalThis as unknown as Record<string, unknown>).fetch = nativeFetch;
});

describe('useCommitPagination selected ref', () => {
  test('history load-more carries the explicit branch ref', async () => {
    await show({ title: 'Commit History', data: rows, hasMore: true, total: 100 }, false, 'refs/heads/side');
    await act(async () => { await handleLoadMore?.(); });
    expect(fields[0]).toEqual({
      actionType: 'history', limit: '50', skip: '50', ref: 'refs/heads/side', root: '/ws', repo: 'app',
    });
  });

  test('graph all-refs load-more omits the ref field', async () => {
    await show({ title: 'Git Graph', data: [...rows], hasMore: true, total: 100 }, true, undefined);
    await act(async () => { await handleLoadMore?.(); });
    expect(fields[0]).toEqual({
      actionType: 'graph', limit: '50', skip: '50', root: '/ws', repo: 'app',
    });
  });
});
