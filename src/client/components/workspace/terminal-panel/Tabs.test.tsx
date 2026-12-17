/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { TerminalTabs } from '@/client/components/workspace/terminal-panel/Tabs';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement | null = null;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = null;
});

afterAll(() => {
  restoreDomGlobals();
});

function click(node: Element | null | undefined) {
  node?.dispatchEvent(new (window as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('click', { bubbles: true }));
}

describe('terminal tabs strip', () => {
  test('selects, closes, adds and renames tabs', () => {
    const selected: string[] = [];
    const closed: string[] = [];
    const renamed: Array<[string, string]> = [];
    let added = 0;
    container = document.body.appendChild(document.createElement('div'));
    act(() => {
      render(
        h(TerminalTabs, {
          tabs: [{ id: 't1', name: '' }, { id: 't2', name: 'build' }],
          activeId: 't1',
          activeRepo: '.',
          onSelect: (id) => selected.push(id),
          onAdd: () => { added += 1; },
          onClose: (id) => closed.push(id),
          onRename: (id, name) => renamed.push([id, name]),
          onAdopt: () => {},
        }),
        container as HTMLElement,
      );
    });

    const buttons = [...container.querySelectorAll('button')];
    const tab2 = buttons.find((button) => button.textContent?.includes('build'));
    expect(tab2).toBeDefined();
    act(() => click(tab2));
    expect(selected).toEqual(['t2']);

    const plus = container.querySelector('button[aria-label="New terminal"]');
    act(() => click(plus));
    expect(added).toBe(1);

    const closeTab2 = container.querySelector('button[aria-label="Close build"]');
    act(() => click(closeTab2));
    expect(closed).toEqual(['t2']);

    const firstTab = buttons.find((button) => button.textContent?.includes('shell'));
    act(() => {
      firstTab?.dispatchEvent(new (window as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('dblclick', { bubbles: true }));
    });
    const input = container.querySelector('input[aria-label="Rename terminal"]') as HTMLInputElement | null;
    expect(input).toBeDefined();
    if (input) {
      input.value = 'logs';
      act(() => {
        input.dispatchEvent(new (window as unknown as { KeyboardEvent: typeof KeyboardEvent }).KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      });
    }
    expect(renamed).toEqual([['t1', 'logs']]);
  });
});
