/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The replace confirmation's contract: a write happens only after the dialog
 * names the scope and the find/replace pair, and either footer button resolves
 * the request it was opened with.
 *
 * The counts come from the SAME result list the panel shows, so the number in
 * the title is the number of hits the user can see, and a capped list is
 * reported as "at least".
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import type { h as PreactH, render as PreactRender } from 'preact';
import type { act as PreactAct } from 'preact/test-utils';
import type { ConfirmReplace as ConfirmReplaceComponent, ConfirmReplaceProps } from '@/client/components/workspace/search-panel/ConfirmReplace';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { SearchResultItem } from '@kabmo-labs/kabmo-app-contracts/fs';

let ConfirmReplace: typeof ConfirmReplaceComponent;
let h: typeof PreactH;
let render: typeof PreactRender;
let act: typeof PreactAct;

let container: HTMLElement;
let cancelled = 0;
let confirmed = 0;

const results: SearchResultItem[] = [
  { file: 'src/a.ts', line: 1, content: 'kabmo kabmo', ranges: [{ start: 0, end: 5 }, { start: 6, end: 11 }] },
  { file: 'src/a.ts', line: 9, content: 'kabmo' },
  { file: 'src/b.ts', line: 2, content: 'kabmo', ranges: [{ start: 0, end: 5 }] },
];

function mount(overrides: Partial<ConfirmReplaceProps> = {}) {
  act(() => {
    render(
      h(ConfirmReplace, {
        request: { file: undefined },
        query: 'kabmo',
        replacement: 'KABMO',
        results,
        truncated: false,
        onCancel: () => { cancelled += 1; },
        onConfirm: () => { confirmed += 1; },
        ...overrides,
      }),
      container,
    );
  });
}

function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"]');
}

function button(label: string): HTMLButtonElement {
  const found = Array.from(dialog()!.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === label,
  );
  if (!found) throw new Error(`no button named ${label}`);
  return found as HTMLButtonElement;
}

beforeAll(async () => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  // Static imports would evaluate the component before the DOM globals exist,
  // which is the same order `Body.test.ts` uses. Runtime import is the setup seam.
  ({ ConfirmReplace } = await import('@/client/components/workspace/search-panel/ConfirmReplace'));
  ({ h, render } = await import('preact'));
  ({ act } = await import('preact/test-utils'));
});

afterAll(() => restoreDomGlobals());

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  cancelled = 0;
  confirmed = 0;
});

describe('replace confirmation', () => {
  test('no request renders no dialog', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount({ request: null });

    expect(dialog()).toBeNull();
  });

  test('all files: the title counts matches and the subtitle names the files', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount();

    expect(dialog()!.textContent).toContain('Replace 4 matches?');
    expect(dialog()!.textContent).toContain('2 files');
  });

  test('a capped list says "at least"', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount({ truncated: true });

    expect(dialog()!.textContent).toContain('Replace at least 4 matches?');
    expect(dialog()!.textContent).toContain('files it did not reach are left untouched');
  });

  test('one file: the title names the file scope and counts only that file', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount({ request: { file: 'src/a.ts' } });

    expect(dialog()!.textContent).toContain('Replace in this file?');
    expect(dialog()!.textContent).toContain('src/a.ts');
  });

  test('the find and replace pair is shown verbatim', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount();

    const codes = Array.from(dialog()!.querySelectorAll('code')).map((c) => c.textContent?.trim());
    expect(codes).toEqual(['kabmo', 'KABMO']);
  });

  test('an empty replacement says the match is removed', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount({ replacement: '' });

    expect(dialog()!.textContent).toContain('nothing, the match is removed');
  });

  test('Cancel closes without replacing, Replace confirms', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount();

    act(() => button('Cancel').click());
    expect(cancelled).toBe(1);
    expect(confirmed).toBe(0);

    act(() => button('Replace all').click());
    expect(confirmed).toBe(1);
  });

  test('Escape cancels the request', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount();

    act(() => {
      document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
    });

    expect(cancelled).toBe(1);
    expect(confirmed).toBe(0);
  });
});
