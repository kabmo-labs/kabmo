/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The adapters that hand the HOST's controls to the kit.
 *
 * The kit's `Dialog`, `Checkbox` and `Picker` are only as consistent as these
 * three components: if an adapter rendered a different shell, the plugin would
 * get the copy this seam exists to avoid. The assertions are the host's own
 * identity — the modal scrim, the portalled picker's combobox trigger, the
 * palette's checkbox class.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { HostCheckbox, HostDialog, HostPicker } from '@/client/lib/plugins/kit-components';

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
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDom();
});

describe('HostDialog', () => {
  test('renders the app modal shell, not a plugin copy', async () => {
    await act(async () => {
      render(
        h(HostDialog, {
          title: 'Add command',
          onClose: () => {},
          footer: h('button', { id: 'save' }, 'Save'),
          children: h('p', { id: 'body' }, 'body'),
        }),
        container,
      );
    });

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    // The shared shell's scrim class is what proves it is the host's modal.
    expect(container.querySelector('.modal-scrim')).not.toBeNull();
    expect(dialog?.querySelector('button[aria-label="Close"]')).not.toBeNull();
    expect(container.querySelector('#body')).not.toBeNull();
    expect(container.querySelector('#save')).not.toBeNull();
  });
});

describe('HostPicker', () => {
  test('renders the host searchable select as a combobox', async () => {
    await act(async () => {
      render(
        h(HostPicker, {
          value: 'b',
          options: [
            { value: 'a', label: 'Alpha' },
            { value: 'b', label: 'Beta' },
          ],
          placeholder: 'Pick one',
          ariaLabel: 'Demo',
          searchable: false,
          allowEmpty: false,
          onChange: () => {},
        }),
        container,
      );
    });

    const trigger = container.querySelector('[role="combobox"]');
    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toContain('Beta');
    // The native control must not be what a Kabmo plugin sees.
    expect(container.querySelector('select')).toBeNull();
  });
});

describe('HostCheckbox', () => {
  test('renders the palette checkbox', () => {
    render(h(HostCheckbox, { checked: false, ariaLabel: 'hidden', onChange: () => {} }), container);

    const input = container.querySelector('input[type="checkbox"]');
    expect(input?.className).toContain('kabmo-checkbox');
    expect(input?.getAttribute('aria-label')).toBe('hidden');
  });
});
