/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The editor's Replace all confirmation: the dialog names the scope, shows the
 * pair, and states the two ways its count understates the write (a capped list,
 * and the selection toggle that only limits the list).
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import type { h as PreactH, render as PreactRender } from 'preact';
import type { act as PreactAct } from 'preact/test-utils';
import type { ReplaceAllDialog as ReplaceAllDialogComponent, ReplaceAllDialogProps } from '@/client/components/workspace/editor/ReplaceAllDialog';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let ReplaceAllDialog: typeof ReplaceAllDialogComponent;
let h: typeof PreactH;
let render: typeof PreactRender;
let act: typeof PreactAct;

let container: HTMLElement;
let cancelled = 0;
let confirmed = 0;

function mount(overrides: Partial<ReplaceAllDialogProps> = {}) {
  act(() => {
    render(
      h(ReplaceAllDialog, {
        open: true,
        matches: 3,
        truncated: false,
        query: 'alpha',
        replacement: 'OMEGA',
        isRegex: false,
        inSelection: false,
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
  // which is the order the find-widget suite uses. Runtime import is the setup seam.
  ({ ReplaceAllDialog } = await import('@/client/components/workspace/editor/ReplaceAllDialog'));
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

describe('editor replace-all confirmation', () => {
  test('closed renders no dialog', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount({ open: false });

    expect(dialog()).toBeNull();
  });

  test('an exact count is named in the title', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount({ matches: 3 });

    expect(dialog()!.textContent).toContain('Replace 3 matches?');
    expect(dialog()!.textContent).toContain('In this file');
  });

  test('a capped list stops promising an exact count', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount({ matches: 5000, truncated: true });

    expect(dialog()!.textContent).toContain('Replace all matches?');
    expect(dialog()!.textContent).toContain('5,000+ in this list');
    expect(dialog()!.textContent).toContain('Replace all still rewrites every match in the buffer');
  });

  test('the selection toggle that limits the list is called out', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount({ inSelection: true });

    expect(dialog()!.textContent).toContain('The selection toggle limited the match list');
  });

  test('the pair is shown verbatim and an empty replacement says so', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount({ replacement: '' });

    const codes = Array.from(dialog()!.querySelectorAll('code')).map((c) => c.textContent?.trim());
    expect(codes).toEqual(['alpha', 'nothing, the match is removed']);
  });

  test('regex mode explains group references', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount({ isRegex: true });

    expect(dialog()!.textContent).toContain('Group references such as $1 expand against each match');
  });

  test('Cancel cancels, Replace all confirms, Escape cancels', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mount();

    act(() => button('Cancel').click());
    expect(cancelled).toBe(1);
    expect(confirmed).toBe(0);

    act(() => button('Replace all').click());
    expect(confirmed).toBe(1);

    act(() => {
      document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(cancelled).toBe(2);
  });
});
