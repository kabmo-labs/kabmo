/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The action kit: a text button and an icon-only button. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { Button, HeaderButton, IconButton, RefreshButton } from '@kabmo-labs/kabmo-ui/components';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event', 'MouseEvent'] as const;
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

describe('actions', () => {
  test('Button keeps an explicit accessible name and its caller layout', async () => {
    let clicked = 0;
    render(
      h(Button, {
        ariaLabel: 'Merge #12',
        className: 'self-start',
        variant: 'primary',
        onClick: () => {
          clicked += 1;
        },
        children: 'Merge',
      }),
      container,
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Merge #12');
    expect(button.className).toContain('self-start');
    expect(button.className).toContain('bg-ink');
    // The HOST's frame, not a smaller one of the kit's own: `rounded-lg` with
    // `px-3 py-1.5` is what a settings action row draws. A square-cornered,
    // half-size button made every plugin panel read as a different product
    // beside the built-in views.
    expect(button.className).toContain('rounded-lg');
    await act(async () => button.click());
    expect(clicked).toBe(1);
  });

  test('IconButton exposes its disclosure state', async () => {
    render(
      h(IconButton, {
        ariaLabel: 'Add card',
        title: 'Add a card',
        ariaExpanded: true,
        ariaControls: 'body',
        children: '+',
      }),
      container,
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Add card');
    expect(button.getAttribute('title')).toBe('Add a card');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-controls')).toBe('body');
    // The icon frame is `common/header-button`'s: a 6px radius with a 6px pad.
    expect(button.className).toContain('rounded-md');
    expect(button.className).toContain('p-1.5');
  });

  test('HeaderButton is the host header frame, with busy and pressed semantics', async () => {
    let clicked = 0;
    render(
      h(HeaderButton, {
        label: 'Re-read from the host',
        pressed: true,
        busy: true,
        onClick: () => {
          clicked += 1;
        },
        children: h('span', {}, '↻'),
      }),
      container,
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Re-read from the host');
    expect(button.getAttribute('title')).toBe('Re-read from the host');
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    // The pressed toggle holds the hover tint; it does not invert to a solid fill.
    expect(button.className).toContain('bg-ink/10');
    expect(button.className).toContain('rounded-md');
    expect(button.className).toContain('p-1.5');
    await act(async () => button.click());
    expect(clicked).toBe(1);
  });

  test('RefreshButton carries the lucide key the colour mode paints', () => {
    render(
      h(RefreshButton, {
        label: 'Refresh stats',
        title: 'Take a sample now',
        busy: true,
        disabled: true,
        onClick: () => {},
      }),
      container,
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('title')).toBe('Take a sample now');
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.disabled).toBe(true);
    // The colour icon mode keys off `lucide-<name>`; without it the refresh
    // arrow stays monochrome beside a built-in panel's tinted one.
    const glyph = button.querySelector('svg');
    expect(glyph?.getAttribute('class')).toContain('lucide-refresh-cw');
    expect(glyph?.getAttribute('class')).toContain('animate-spin');
  });
});
