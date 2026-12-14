/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Files panel row's two git marks.
 *
 * The name and the dot are TWO marks for ONE fact, so they must wear the same
 * tone. They diverged once: the row re-derived the dot from the `has*` flags
 * with its own priority (deleted first) while the tone came from
 * `buildGitStatusMaps`, so a folder holding an added + modified + deleted file
 * named itself blue and drew a red dot. The assertions here are on the rendered
 * classes, because that is the only thing the reader sees.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { TreeRowLabel } from '@/client/components/workspace/file-explorer/RowLabel';
import { buildGitStatusMaps } from '@/shared/lib/fs/git-status';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { GitChange } from '@kabmo-labs/kabmo-app-contracts/git';

let container: HTMLElement;
let originalGetContext: PropertyDescriptor | undefined;
let originalResizeObserver: PropertyDescriptor | undefined;

class StubResizeObserver {
  static latest: StubResizeObserver | null = null;
  private readonly callback: () => void;

  constructor(callback: () => void) {
    this.callback = callback;
    StubResizeObserver.latest = this;
  }

  observe(_target: Element) {}
  unobserve() {}
  disconnect() {}
  fire() { this.callback(); }
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  originalGetContext = Object.getOwnPropertyDescriptor(window.HTMLCanvasElement.prototype, 'getContext');
  Object.defineProperty(window.HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value() {
      return {
        font: '',
        measureText: (value: string) => ({ width: Array.from(value).length * 10 }),
      };
    },
  });
  originalResizeObserver = Object.getOwnPropertyDescriptor(globalThis, 'ResizeObserver');
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    writable: true,
    value: StubResizeObserver,
  });
});

afterAll(() => {
  if (originalGetContext) Object.defineProperty(window.HTMLCanvasElement.prototype, 'getContext', originalGetContext);
  if (originalResizeObserver) Object.defineProperty(globalThis, 'ResizeObserver', originalResizeObserver);
  else Reflect.deleteProperty(globalThis, 'ResizeObserver');
  restoreDomGlobals();
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  StubResizeObserver.latest = null;
});

function change(file: string, status: string, staged = false): GitChange {
  return { file, status, staged } as GitChange;
}

/** Render the row for `src` and hand back its name span and dot span. */
function mountFolderRow(changes: GitChange[]): { name: Element; dot: Element } {
  const folderStatus = buildGitStatusMaps(changes).folderMap.get('src');
  if (!folderStatus) throw new Error('test fixture registers no src folder');

  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    render(
      h(TreeRowLabel, {
        name: 'src',
        path: 'src',
        isFolder: true,
        isOpen: true,
        ignored: false,
        gitStatus: null,
        folderStatus,
      }),
      container,
    );
  });

  const name = container.querySelector('span.truncate');
  const dot = container.querySelector('span.rounded-full');
  if (!name || !dot) throw new Error('row drew no name or no dot');
  return { name, dot };
}

/** Render one file row and hand back its name span. */
function mountFileRow(name: string): HTMLSpanElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    render(
      h(TreeRowLabel, {
        name,
        path: name,
        isFolder: false,
        isOpen: false,
        ignored: false,
        gitStatus: null,
        folderStatus: null,
      }),
      container,
    );
  });
  const span = container.querySelector<HTMLSpanElement>('span.truncate');
  if (!span) throw new Error('row drew no name');
  return span;
}

async function setRowWidth(span: HTMLElement, width: number): Promise<void> {
  Object.defineProperty(span, 'clientWidth', { configurable: true, get: () => width });
  await act(async () => { StubResizeObserver.latest?.fire(); });
}

describe('TreeRowLabel long filenames', () => {
  test('keeps both ends with the ellipsis in the middle', async () => {
    const span = mountFileRow('long-prefix-file-name.ts');
    await setRowWidth(span, 150);
    expect(span.textContent).toBe('long-pr…name.ts');
    expect(span.getAttribute('title')).toBe('long-prefix-file-name.ts');
  });

  test('refits when the panel widens and drops the title once whole', async () => {
    const span = mountFileRow('long-prefix-file-name.ts');
    await setRowWidth(span, 150);
    expect(span.textContent).toBe('long-pr…name.ts');

    await setRowWidth(span, 240);
    expect(span.textContent).toBe('long-prefix-file-name.ts');
    expect(span.getAttribute('title') || '').toBe('');
  });

  test('leaves an unmeasured row whole', () => {
    const span = mountFileRow('long-prefix-file-name.ts');
    expect(span.textContent).toBe('long-prefix-file-name.ts');
  });
});

describe('TreeRowLabel folder marks', () => {
  test('add + modified + delete paints the dot blue like the name', () => {
    const { name, dot } = mountFolderRow([
      change('src/a.ts', 'A '),
      change('src/b.ts', ' M'),
      change('src/c.ts', ' D'),
    ]);
    expect(name.classList.contains('text-info-text')).toBe(true);
    expect(dot.classList.contains('bg-info')).toBe(true);
    expect(dot.classList.contains('bg-error')).toBe(false);
  });

  test('a deleted-only folder is red in both marks', () => {
    const { name, dot } = mountFolderRow([change('src/a.ts', ' D')]);
    expect(name.classList.contains('text-error-text')).toBe(true);
    expect(dot.classList.contains('bg-error')).toBe(true);
  });
});
