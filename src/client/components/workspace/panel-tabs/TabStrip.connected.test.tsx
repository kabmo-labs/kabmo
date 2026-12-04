/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The CONNECTED chip: the active tab is the body's surface, open at the bottom,
 * sitting on the strip's floor.
 *
 * Split from `TabStrip.test.tsx` for the per-file ceiling; the harness is the
 * same pure-props render, because the contract is about classes the DOM can be
 * asked for rather than about a pixel composite.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { PanelTabStrip } from '@/client/components/workspace/panel-tabs/TabStrip';
import type { ResolvedPanel } from '@/client/components/workspace/plugin-panel/catalog';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};

let container: HTMLElement;

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    nativeGlobals[key] = target[key];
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
  render(null, container);
  container.remove();
});

function panel(id: string, label: string): ResolvedPanel {
  return {
    id,
    side: 'right',
    title: `${label} — title`,
    label,
    name: '',
    builtin: true,
    requiresWorkspace: false,
    liveWhileHidden: false,
    minWidth: 200,
    defaultWidth: 268,
    defaultFraction: 0.28,
    render: () => null,
  };
}

function mount(layout: 'desktop' | 'mobile' = 'desktop') {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    render(
      h(PanelTabStrip, {
        tabs: ['files', 'git'],
        panels: new Map([
          ['files', panel('files', 'Files')],
          ['git', panel('git', 'GIT')],
        ]),
        active: 'files',
        layout,
        onAdd: () => {},
        onSelect: () => {},
        onClose: () => {},
      }),
      container,
    );
  });
}

describe('connected chip', () => {
  test('the active chip is the body surface with an open bottom', () => {
    mount();
    const [active, inactive] = [...container.querySelectorAll('[role="tab"]')] as HTMLElement[];
    // The chip is the view's own surface, with a top/side hairline and an OPEN
    // bottom, so the rule under the strip stops at the tab and the column reads
    // as one piece instead of a band over a pane.
    expect(active.className).toContain('rounded-t-md');
    expect(active.className).toContain('bg-paper');
    expect(active.className).toContain('border-t');
    // Side borders continue into the neck, so the tab's shape reaches the
    // body; the bottom stays open.
    expect(active.className).toContain('border-x');
    expect(active.className).not.toContain('border-b');
    expect(inactive.className).not.toContain('rounded-t-md');
  });

  test('the chip is centred on the add control, and a neck closes the gap', () => {
    mount();
    const chip = container.querySelector('[role="tab"]') as HTMLElement;
    // The `+` is the strip's 28px reference; the chip is the same box, centred
    // on the same line. The neck, not the chip, reaches the rule below.
    expect(chip.className).toContain('h-7');
    expect(chip.parentElement?.className).toContain('items-center');
    const neck = chip.parentElement?.querySelector('[data-panel-tab-neck]') as HTMLElement;
    expect(neck).not.toBeNull();
    expect(neck.className).toContain('bottom-0');
    expect(neck.className).toContain('h-2');
    expect(neck.className).toContain('border-x');
    expect(neck.className).toContain('bg-paper');
  });

  test('an inactive chip carries no neck on either layout', () => {
    mount();
    const chips = [...container.querySelectorAll('[role="tab"]')] as HTMLElement[];
    expect(chips[1].parentElement?.querySelector('[data-panel-tab-neck]')).toBeNull();
    render(null, container);
    container.remove();
    mount('mobile');
    const phoneChips = [...container.querySelectorAll('[role="tab"]')] as HTMLElement[];
    expect(phoneChips[1].parentElement?.querySelector('[data-panel-tab-neck]')).toBeNull();
  });

  test('the inactive chip hover plate is ONE surface the active tab height', () => {
    mount();
    const [active, inactive] = [...container.querySelectorAll('[role="tab"]')] as HTMLElement[];
    const wrapper = inactive.parentElement as HTMLElement;
    const hover = wrapper.querySelector('[data-panel-tab-hover]') as HTMLElement;
    expect(hover).not.toBeNull();
    // A single plate from the chip's top to the row's floor: no chip tint plus
    // a second tail, which is where the junction used to show a patahan.
    expect(inactive.querySelector('[data-panel-tab-hover]')).toBeNull();
    expect(hover.className).toContain('rounded-t-md');
    expect(hover.style.top).toBe('6px');
    expect(hover.style.bottom).toBe('0px');
    // The active chip uses its paper neck, never the tinted hover plate.
    expect(active.parentElement?.querySelector('[data-panel-tab-hover]')).toBeNull();
  });

  test('the strip hairline is an inner layer the chip can cover', () => {
    mount();
    // A `border-b` lives outside the content box, so a chip that reaches the
    // floor could never paint over it.
    const strip = container.querySelector('[role="tablist"]') as HTMLElement;
    const rule = strip.querySelector('[data-panel-strip-rule]') as HTMLElement;
    expect(strip.className).not.toContain('border-b');
    expect(rule).not.toBeNull();
    expect(rule.className).toContain('bottom-0');
  });

  test('the phone chip is connected too, clipped by its row', () => {
    mount('mobile');
    const active = container.querySelector('[role="tab"]') as HTMLElement;
    // Same surface language as the desktop column; only the neck's placement
    // differs, because a phone wrapper is the chip's own box rather than the
    // full 40px row.
    expect(active.className).toContain('rounded-t-md');
    expect(active.className).toContain('bg-paper');
    expect(active.className).not.toContain('bg-ink/[0.08]');
    const neck = active.parentElement?.querySelector('[data-panel-tab-neck]') as HTMLElement;
    expect(neck).not.toBeNull();
    expect(neck.className).toContain('top-full');
    expect(neck.className).toContain('h-3');
  });
});
