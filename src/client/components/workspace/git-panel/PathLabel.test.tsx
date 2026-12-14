import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { GitFileItem } from '@/client/components/workspace/git-panel/FileItem';
import { GitConflictItem } from '@/client/components/workspace/git-panel/ConflictItem';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { GitChange } from '@/shared/types';

const CHAR_WIDTH = 6;

let container: HTMLElement;
let pathWidth = 0;
let fireResize: (() => void) | null = null;

let originalClientWidth: PropertyDescriptor | undefined;
let originalGetContext: PropertyDescriptor | undefined;
let nativeResizeObserver: unknown;

class StubResizeObserver {
  constructor(callback: () => void) {
    fireResize = callback;
  }
  observe() {}
  disconnect() {}
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  originalGetContext = Object.getOwnPropertyDescriptor(window.HTMLCanvasElement.prototype, 'getContext');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get(this: HTMLElement) {
      if (this.hasAttribute?.('data-path-ellipsis')) return pathWidth;
      return originalClientWidth?.get?.call(this) ?? 0;
    },
  });
  Object.defineProperty(window.HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value() {
      return {
        font: '',
        measureText(text: string) {
          return { width: text.length * CHAR_WIDTH };
        },
      };
    },
  });
  nativeResizeObserver = (globalThis as unknown as Record<string, unknown>).ResizeObserver;
  (globalThis as unknown as Record<string, unknown>).ResizeObserver = StubResizeObserver;
});

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
  }
  pathWidth = 0;
  fireResize = null;
});

afterAll(() => {
  if (originalClientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', originalClientWidth);
  if (originalGetContext) Object.defineProperty(window.HTMLCanvasElement.prototype, 'getContext', originalGetContext);
  const target = globalThis as unknown as Record<string, unknown>;
  if (nativeResizeObserver === undefined) delete target.ResizeObserver;
  else target.ResizeObserver = nativeResizeObserver;
  restoreDomGlobals();
});

function change(file: string, status = ' M'): GitChange {
  return { file, status, staged: false } as GitChange;
}

async function mountFile(file: string, width: number): Promise<HTMLElement> {
  pathWidth = width;
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(
      h(GitFileItem, {
        change: change(file),
        isStaged: false,
        onAction: () => {},
      }),
      container,
    );
  });
  return container;
}

function pathElement(root: HTMLElement): HTMLElement {
  const el = root.querySelector<HTMLElement>('[data-path-ellipsis]');
  if (!el) throw new Error('row rendered no path');
  return el;
}

function fileNameElement(root: HTMLElement, name: string): HTMLElement {
  const el = [...root.querySelectorAll<HTMLElement>('span')].find((span) => span.textContent === name);
  if (!el) throw new Error('row rendered no filename');
  return el;
}

describe('git change row path label', () => {
  test('keeps the filename whole and middle-ellipsises the path in the space left over', async () => {
    const file = 'src/client/components/workspace/git-panel/very-long-file-name.tsx';
    const root = await mountFile(file, 15 * CHAR_WIDTH);

    const name = fileNameElement(root, 'very-long-file-name.tsx');
    expect(name.className).toContain('truncate');
    expect(name.className).not.toContain('flex-1');
    expect(name.getAttribute('title')).toBe(file);

    const dir = pathElement(root);
    expect(dir.className).toContain('flex-1');
    expect(dir.className).toContain('min-w-0');
    expect(dir.textContent).toBe('src/cli…t-panel');
    expect(dir.getAttribute('title')).toBe('src/client/components/workspace/git-panel');
  });

  test('shows the full path when there is room and recomputes when the box resizes', async () => {
    const dirPath = 'src/client/components/workspace/git-panel';
    const file = `${dirPath}/file.ts`;
    const root = await mountFile(file, 80 * CHAR_WIDTH);
    expect(pathElement(root).textContent).toBe(dirPath);

    pathWidth = 15 * CHAR_WIDTH;
    await act(async () => {
      fireResize?.();
    });
    expect(pathElement(root).textContent).toBe('src/cli…t-panel');
  });

  test('middle-ellipsises a short directory when whole segments cannot both fit', async () => {
    const root = await mountFile('src/client/file.ts', 6 * CHAR_WIDTH);
    expect(pathElement(root).textContent).toBe('sr…ent');
  });

  test('conflict rows use the same filename-priority middle-ellipsised path', async () => {
    pathWidth = 15 * CHAR_WIDTH;
    container = document.createElement('div');
    document.body.appendChild(container);
    const file = 'src/client/components/workspace/git-panel/shared.txt';
    await act(async () => {
      render(
        h(GitConflictItem, {
          change: change(file, 'UU'),
          onResolve: () => {},
        }),
        container,
      );
    });
    expect(pathElement(container).textContent).toBe('src/cli…t-panel');
    expect(fileNameElement(container, 'shared.txt')).toBeDefined();
  });
});
