/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A long option grows a chevron that reveals its whole label; an option that
 * fits carries no extra control.
 *
 * The failure this pins: omp's `ask` prompt asks for short labels, but a model
 * that writes a sentence truncates into an ellipsis, and an ellipsized choice
 * is a choice the user cannot read before picking it.
 *
 * happy-dom lays nothing out, so `clientWidth`/`scrollWidth` are stubbed at the
 * PROTOTYPE level — the same shim the toolbar test uses. The component's own
 * measurement reads those values on its first effect, which is what makes the
 * conditional chevron testable at all.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { OptionRow } from '@/client/components/workspace/chat-timeline/tool-renderers/ask-panel/OptionRow';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;
/** What the fake layout reports: a wide label overflows, a narrow one does not. */
let overflows = false;

let originalClientWidth: PropertyDescriptor | undefined;
let originalScrollWidth: PropertyDescriptor | undefined;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  originalScrollWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => 140,
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get: () => (overflows ? 420 : 140),
  });
});

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
  }
  overflows = false;
});

afterAll(() => {
  if (originalClientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', originalClientWidth);
  if (originalScrollWidth) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', originalScrollWidth);
  restoreDomGlobals();
});

function mount(label: string, onClick: () => void = () => {}): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    render(h(OptionRow, { label, onClick }), container);
  });
}

const expandControl = (): HTMLElement | null =>
  container.querySelector('[aria-label="Show the full option text"], [aria-label="Collapse the option text"]');

const labelSpan = (): HTMLElement => container.querySelector('[data-option-label]') as HTMLElement;

describe('OptionRow long labels', () => {
  test('a label wider than the row grows a chevron that reveals it', () => {
    overflows = true;
    mount('Replace the whole authentication layer with a session store');

    const control = expandControl();
    expect(control).not.toBeNull();
    expect(control?.getAttribute('aria-expanded')).toBe('false');
    expect(labelSpan().className).toContain('truncate');

    act(() => {
      (control as HTMLElement).click();
    });

    expect(labelSpan().className).not.toContain('truncate');
    expect(labelSpan().className).toContain('break-words');
    expect(expandControl()?.getAttribute('aria-expanded')).toBe('true');

    act(() => {
      (expandControl() as HTMLElement).click();
    });

    expect(labelSpan().className).toContain('truncate');
    expect(expandControl()?.getAttribute('aria-expanded')).toBe('false');
  });

  test('a label that fits carries no expand control', () => {
    mount('red');

    expect(expandControl()).toBeNull();
    expect(labelSpan().className).toContain('truncate');
  });

  test('expanding is never read as picking the option', () => {
    overflows = true;
    let picked = 0;
    mount('Replace the whole authentication layer with a session store', () => {
      picked += 1;
    });

    act(() => {
      (expandControl() as HTMLElement).click();
    });
    expect(picked).toBe(0);

    act(() => {
      (container.querySelector('button') as HTMLElement).click();
    });
    expect(picked).toBe(1);
  });
});
