/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `useCommitView` owns the modal's mode and selected ref: page data decides the
 * selection, closing drops the page and returns to the workspace default, and
 * every action carries the selected ref when there is one.
 */

import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from 'bun:test';
import { Window } from 'happy-dom';
import type { h as PreactH, render as PreactRender } from 'preact';
import type { act as PreactAct } from 'preact/test-utils';
import type { useCommitView as UseCommitView } from '@/client/hooks/workspace/commit-view';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { CommitHistoryPage } from '@kabmo-labs/kabmo-app-contracts/git';

// Imported dynamically after the window exists: a static import evaluates
// Preact against the runner's windowless global and the render dies first.
let useCommitView: typeof UseCommitView;
let h: typeof PreactH;
let render: typeof PreactRender;
let act: typeof PreactAct;

interface ViewHandle {
  isGraphMode: boolean;
  isRefreshing: boolean;
  selectedRef: string;
  toggleMode: (graph: boolean) => void;
  selectRef: (ref: string) => void;
  refresh: () => void;
}

let exposed: ViewHandle | null = null;
let output: CommitHistoryPage | null = null;
let workspaceBranch = 'main';
const actions: Array<{ type: string; extra?: Record<string, string> }> = [];

function record(type: string, _file?: string, extra?: Record<string, string>) {
  actions.push({ type, extra });
}

function Probe() {
  exposed = useCommitView({ output, workspaceBranch, onExecuteAction: record });
  return null;
}

async function show(next: CommitHistoryPage | null, branch = 'main') {
  output = next;
  workspaceBranch = branch;
  if (!container) {
    container = document.createElement('div');
    document.body.appendChild(container);
  }
  await act(async () => {
    render(h(Probe, {}), container as HTMLElement);
  });
}

let container: HTMLElement | null = null;

function page(title: string, ref?: string): CommitHistoryPage {
  return { title, data: [], hasMore: false, total: 0, ref };
}

beforeAll(async () => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  ({ useCommitView } = await import('@/client/hooks/workspace/commit-view'));
  ({ h, render } = await import('preact'));
  ({ act } = await import('preact/test-utils'));
});

afterEach(() => {
  actions.length = 0;
  jest.useRealTimers();
});

afterAll(() => {
  if (container) {
    render(null, container);
    container.remove();
  }
  restoreDomGlobals();
});

describe('useCommitView', () => {
  test('history defaults to the workspace branch, graph to all refs', async () => {
    await show(page('Commit History'));
    expect(exposed?.isGraphMode).toBe(false);
    expect(exposed?.selectedRef).toBe('refs/heads/main');

    await show(page('Git Graph'));
    expect(exposed?.isGraphMode).toBe(true);
    expect(exposed?.selectedRef).toBe('');

    await show(page('Commit History', 'refs/heads/side'));
    expect(exposed?.selectedRef).toBe('refs/heads/side');
  });

  test('closing drops the selected ref and reopening returns to the workspace default', async () => {
    await show(page('Commit History', 'refs/heads/side'));
    expect(exposed?.selectedRef).toBe('refs/heads/side');
    await show(null);
    await show(page('Commit History'));
    expect(exposed?.selectedRef).toBe('refs/heads/main');

    await show(page('Git Graph', 'refs/heads/side'));
    expect(exposed?.selectedRef).toBe('refs/heads/side');
    await show(null);
    await show(page('Git Graph'));
    expect(exposed?.selectedRef).toBe('');
  });

  test('history detached checkout selects HEAD', async () => {
    await show(page('Commit History'), 'HEAD');
    expect(exposed?.selectedRef).toBe('HEAD');
  });

  test('selection, mode switches and refresh carry the ref that belongs to the mode', async () => {
    await show(page('Commit History', 'refs/heads/side'));
    exposed?.selectRef('refs/heads/main');
    exposed?.toggleMode(true);
    expect(actions).toEqual([
      { type: 'history', extra: { ref: 'refs/heads/main' } },
      { type: 'graph', extra: undefined },
    ]);

    actions.length = 0;
    await show(page('Git Graph', 'refs/heads/side'));
    exposed?.selectRef('');
    exposed?.toggleMode(false);
    expect(actions).toEqual([
      { type: 'graph', extra: undefined },
      { type: 'history', extra: undefined },
    ]);

    actions.length = 0;
    jest.useFakeTimers();
    await show(page('Commit History', 'refs/heads/side'));
    await act(async () => { exposed?.refresh(); });
    expect(actions).toEqual([{ type: 'history', extra: { ref: 'refs/heads/side' } }]);
    expect(exposed?.isRefreshing).toBe(true);
    await act(async () => { jest.advanceTimersByTime(600); });
    expect(exposed?.isRefreshing).toBe(false);
  });
});
