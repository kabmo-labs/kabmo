/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Files header's branch label.
 *
 * The label describes the working tree the tree beside it is read from, so it
 * must be drawn for a repository and absent everywhere the header cannot make
 * that claim: no branch read yet, or a scope that is not a repository. A label
 * that always renders would name a ref on a folder with no git state at all.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import 'preact/compat';

import { FileExplorerToolbar, type FileExplorerToolbarProps } from '@/client/components/workspace/file-explorer/Toolbar';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const nativeFetch = Bun.fetch;
let container: HTMLElement | undefined;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = undefined;
  (globalThis as unknown as Record<string, unknown>).fetch = nativeFetch;
});

afterAll(() => {
  restoreDomGlobals();
});

async function mount(overrides: Partial<FileExplorerToolbarProps> = {}): Promise<HTMLElement> {
  // The picker's modal lists repos over HTTP; a mount that never opens it still
  // must not leave the read unstubbed.
  (globalThis as unknown as Record<string, unknown>).fetch = async () =>
    new Response(JSON.stringify({ success: true, details: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });

  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(
      h(FileExplorerToolbar, {
        rootPath: '/ws',
        activeRepo: '.',
        repos: ['.'],
        reposScanning: false,
        onRefreshRepos: () => {},
        onSelectRepo: () => {},
        searchQuery: '',
        onSearchChange: () => {},
        onRefresh: () => {},
        refreshing: false,
        branch: 'feat/panel-header',
        isRepo: true,
        ...overrides,
      }),
      container as HTMLElement,
    );
  });
  return container;
}

describe('FileExplorerToolbar branch label', () => {
  test('draws the checked-out branch as a label beside the picker', async () => {
    const el = await mount();
    const label = el.querySelector<HTMLElement>('[data-branch-label]');
    expect(label?.textContent).toContain('feat/panel-header');
    expect(label?.getAttribute('title')).toBe('On branch feat/panel-header');
    // A label, not a control: no picker/listbox role and nothing to click.
    expect(label?.getAttribute('role')).toBeNull();
    expect(label?.querySelector('button')).toBeNull();
  });

  test('claims no branch before one has been read', async () => {
    const el = await mount({ branch: '' });
    expect(el.querySelector('[data-branch-label]')).toBeNull();
  });

  test('claims no branch for a scope that is not a working tree', async () => {
    const el = await mount({ isRepo: false });
    expect(el.querySelector('[data-branch-label]')).toBeNull();
  });
});
