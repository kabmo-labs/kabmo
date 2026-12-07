/**
 * The array row editor.
 *
 * omp's panel treats any array with `ui.options` as a multi-select, and only
 * `ui.ordered` keys carry a meaningful order; `input.continueShortcuts`
 * (19.4.8) is the first unordered array with options, and rendering it as the
 * single-select `choices` branch would commit a string where omp expects an
 * array. These assertions are about the RENDERED control and the committed
 * value, not the class list.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import type { SchemaEntry } from '@kabmo-labs/kabmo-omp/schema/schema-types';
import { RowEditor } from '@/client/components/settings/categories/omp-settings/RowEditor';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'HTMLInputElement', 'Event', 'MouseEvent', 'KeyboardEvent'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};

let container: HTMLElement;

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (nativeGlobals[key] === undefined) delete target[key];
    else target[key] = nativeGlobals[key];
  }
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
});

const OPTIONS = [
  { value: '.', label: '.', description: '' },
  { value: 'c', label: 'c', description: '' },
];

function entry(ordered: boolean): SchemaEntry {
  return {
    type: 'array',
    default: ['.', 'c'],
    ui: { tab: 'interaction', group: 'Input', label: 'Continue Shortcuts', description: '', options: OPTIONS, ordered },
  };
}

async function mount(options: {
  ordered: boolean;
  value: unknown;
  onCommit: (key: string, value: unknown) => Promise<boolean>;
}): Promise<void> {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(
      h(RowEditor, {
        entryKey: 'input.continueShortcuts',
        entry: entry(options.ordered),
        value: options.value,
        initialValue: options.value,
        onChangeDirty: () => {},
        onCommit: options.onCommit,
        saving: false,
        saveError: false,
      }),
      container,
    );
  });
}

function click(label: string): void {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!button) throw new Error(`no button labelled ${label}`);
  button.click();
}

describe('RowEditor array options', () => {
  test('renders an unordered array as chips with no reorder controls', async () => {
    const commits: unknown[] = [];
    await mount({
      ordered: false,
      value: ['.', 'c'],
      onCommit: async (key, value) => {
        commits.push([key, value]);
        return true;
      },
    });

    expect(container.textContent).toContain('.');
    expect(container.textContent).toContain('c');
    expect(container.querySelector('button[aria-label^="Move "]')).toBeNull();

    await act(async () => click('Remove .'));
    expect(commits).toEqual([['input.continueShortcuts', ['c']]]);
  });

  test('keeps the reorder controls on an ordered array', async () => {
    const commits: unknown[] = [];
    await mount({
      ordered: true,
      value: ['b', 'a'],
      onCommit: async (key, value) => {
        commits.push([key, value]);
        return true;
      },
    });

    await act(async () => click('Move a earlier'));
    expect(commits).toEqual([['input.continueShortcuts', ['a', 'b']]]);
  });
});
