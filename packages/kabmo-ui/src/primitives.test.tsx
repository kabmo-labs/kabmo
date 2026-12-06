/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The primitives that render the HOST's controls.
 *
 * Two properties matter and neither is visual: the wrapper must reach the
 * injected host component when one exists, and it must stay usable (degraded,
 * not blank) in a plugin's own test harness where no host is running. A wrapper
 * that silently fell back inside Kabmo would reintroduce the second dialog
 * shell this seam exists to remove.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { configureUiKit } from '@kabmo-labs/kabmo-ui';
import { makeUiKitServices } from '@kabmo-labs/kabmo-sdk/testing';
import { Checkbox, Dialog, Picker, toast } from '@kabmo-labs/kabmo-ui/components';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event', 'KeyboardEvent'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
let window_: Window | null = null;
let container: HTMLDivElement;

function installDom(): void {
  window_ = new Window();
  const target = globalThis as unknown as Record<string, unknown>;
  const source = window_ as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = source[key];
  }
}

function restoreDom(): void {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    const value = nativeGlobals[key];
    if (value === undefined) delete target[key];
    else target[key] = value;
  }
  window_ = null;
}

beforeEach(() => {
  installDom();
  configureUiKit(makeUiKitServices());
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  configureUiKit(makeUiKitServices());
  restoreDom();
});

describe('with a host', () => {
  test('renders the host dialog, checkbox and picker, not local copies', () => {
    configureUiKit({
      ...makeUiKitServices(),
      dialog: () => () => h('div', { id: 'host-dialog' }, 'host dialog'),
      checkbox: () => () => h('input', { id: 'host-checkbox', type: 'checkbox' }),
      picker: () => () => h('div', { id: 'host-picker' }, 'host picker'),
    });

    render(
      h('div', {}, [
        h(Dialog, { title: 'Demo', onClose: () => {}, children: h('p', {}, 'body') }),
        h(Checkbox, { checked: true, ariaLabel: 'demo', onChange: () => {} }),
        h(Picker, { value: '', options: [], placeholder: 'Pick', ariaLabel: 'Pick', onChange: () => {} }),
      ]),
      container,
    );

    expect(container.querySelector('#host-dialog')).not.toBeNull();
    expect(container.querySelector('#host-checkbox')).not.toBeNull();
    expect(container.querySelector('#host-picker')).not.toBeNull();
    // The local shells must not also render.
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('without a host', () => {
  test('Dialog keeps the title, content, form submit and Escape', async () => {
    let closed = 0;
    let submitted = 0;
    await act(async () => {
      render(
        h(Dialog, {
          title: 'Edit command',
          onClose: () => {
            closed += 1;
          },
          form: { onSubmit: () => { submitted += 1; } },
          footer: h('button', { type: 'submit' }, 'Save'),
          children: h('p', { id: 'field' }, 'content'),
        }),
        container,
      );
    });

    expect(container.querySelector('[role="dialog"]')?.textContent).toContain('Edit command');
    expect(container.querySelector('#field')).not.toBeNull();

    // Preact attaches passive effects after paint; the Escape listener is one.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    await act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(submitted).toBe(1);
    expect(closed).toBe(1);
  });

  test('Checkbox is a real checkbox and reports the next state', () => {
    const seen: boolean[] = [];
    render(
      h(Checkbox, { checked: false, ariaLabel: 'hidden', onChange: (next) => seen.push(next) }),
      container,
    );
    const input = container.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(input.getAttribute('aria-label')).toBe('hidden');
    input.checked = true;
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(seen).toEqual([true]);
  });

  test('Picker keeps the options and reports the chosen value', () => {
    const seen: string[] = [];
    render(
      h(Picker, {
        value: 'b',
        options: [
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ],
        placeholder: 'Pick one',
        ariaLabel: 'Demo',
        allowEmpty: false,
        onChange: (next) => seen.push(next),
      }),
      container,
    );
    const select = container.querySelector('select') as HTMLSelectElement;
    expect(select.value).toBe('b');
    expect(select.options).toHaveLength(2);
    select.value = 'a';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(seen).toEqual(['a']);
  });
});

describe('toast', () => {
  test('goes to the host stack when one is wired', () => {
    const seen: Array<{ message: string; tone: string }> = [];
    configureUiKit({
      ...makeUiKitServices(),
      toast: (message, tone) => seen.push({ message, tone: tone ?? 'error' }),
    });

    toast('Saved', 'success');
    expect(seen).toEqual([{ message: 'Saved', tone: 'success' }]);
  });
});
