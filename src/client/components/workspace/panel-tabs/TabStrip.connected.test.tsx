/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The connected tab (desktop and the phone's LEFT drawer): full row, 8px top
 * corners; the phone's RIGHT drawer keeps the chip. Also the one hover plate
 * and the pinned tab's name-hugging width.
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

const SESSIONS = panel('sessions', 'Sessions');
const FILES = panel('files', 'Files');

function mount(props: Partial<Parameters<typeof PanelTabStrip>[0]> = {}) {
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
        onAdd: () => {},
        onSelect: () => {},
        onClose: () => {},
        ...props,
      }),
      container,
    );
  });
}

describe('connected tabs', () => {
  test('desktop active is full-height paper with 8px top corners and an open bottom', () => {
    mount();
    const [active, inactive] = [...container.querySelectorAll('[role="tab"]')] as HTMLElement[];
    expect(active.className).toContain('h-full');
    expect(active.className).toContain('bg-paper');
    expect(active.className).toContain('rounded-t-md');
    expect(active.className).toContain('border-x');
    expect(active.className).toContain('border-t');
    expect(active.className).toContain('border-ink/20');
    expect(active.className).not.toContain('border-b');
    expect(active.style.borderTopLeftRadius).toBe('8px');
    expect(active.style.borderTopRightRadius).toBe('8px');
    expect(active.style.borderBottomLeftRadius).toBe('');
    const wrapper = active.parentElement as HTMLElement;
    expect(wrapper.className).toContain('items-stretch');
    expect(wrapper.className).toContain('pt-0.5');
    expect(wrapper.querySelector('[data-panel-tab-neck]')).toBeNull();
    expect(inactive.className).not.toContain('rounded-t-md');
  });

  test('the mobile LEFT drawer keeps the connected row', () => {
    mount({ layout: 'mobile' });
    const [active, inactive] = [...container.querySelectorAll('[role="tab"]')] as HTMLElement[];
    expect(active.className).toContain('h-full');
    expect(active.className).toContain('rounded-t-md');
    expect(active.className).toContain('border-ink/20');
    expect(active.style.borderTopLeftRadius).toBe('8px');
    const wrapper = active.parentElement as HTMLElement;
    expect(wrapper.className).toContain('items-stretch');
    expect(inactive.parentElement?.querySelector('[data-panel-tab-hover]')).not.toBeNull();
    const scroller = container.querySelector('.no-scrollbar') as HTMLElement;
    expect(scroller.className).toContain('items-stretch');
  });

  test('mobile active is a pill again, with no neck', () => {
    mount({ layout: 'mobile', connected: false });
    const active = container.querySelector('[role="tab"]') as HTMLElement;
    expect(active.className).toContain('h-9');
    expect(active.className).toContain('rounded-md');
    expect(active.className).toContain('bg-ink/[0.08]');
    expect(active.className).not.toContain('border-x');
    expect(active.parentElement?.className).toContain('items-center');
    expect(active.parentElement?.querySelector('[data-panel-tab-neck]')).toBeNull();
  });

  test('the inactive hover plate is one surface, desktop only', () => {
    mount();
    const [active, inactive] = [...container.querySelectorAll('[role="tab"]')] as HTMLElement[];
    const wrapper = inactive.parentElement as HTMLElement;
    const hover = wrapper.querySelector('[data-panel-tab-hover]') as HTMLElement;
    expect(hover).not.toBeNull();
    expect(inactive.querySelector('[data-panel-tab-hover]')).toBeNull();
    expect(hover.className).toContain('top-0.5');
    expect(hover.className).toContain('bottom-0');
    expect(hover.className).toContain('rounded-t-md');
    expect(hover.style.borderTopLeftRadius).toBe('8px');
    expect(hover.style.borderTopRightRadius).toBe('8px');
    // The active chip uses its paper surface, never the tinted hover plate.
    expect(active.parentElement?.querySelector('[data-panel-tab-hover]')).toBeNull();
    render(null, container);
    container.remove();
    mount({ layout: 'mobile', connected: false });
    expect(container.querySelector('[data-panel-tab-hover]')).toBeNull();
  });

  test('the pinned view hugs its label and reserves no close column', () => {
    mount({
      tabs: ['sessions', 'files'],
      panels: new Map([
        ['sessions', SESSIONS],
        ['files', FILES],
      ]),
      active: 'sessions',
      pinned: 'sessions',
    });
    const pinned = container.querySelector('[data-panel-tab="sessions"]') as HTMLElement;
    const file = container.querySelector('[data-panel-tab="files"]') as HTMLElement;
    expect(pinned.className).toContain('min-w-0');
    expect(pinned.className).not.toContain('min-w-[80px]');
    const pinnedTrigger = pinned.querySelector('button[aria-label]:not([aria-label^="Tutup"])') as HTMLElement;
    expect(pinnedTrigger.className).toContain('pr-2');
    expect(pinned.querySelector('[aria-label^="Tutup tab"]')).toBeNull();
    expect(file.className).toContain('min-w-[80px]');
    const fileTrigger = file.querySelector('button[aria-label]:not([aria-label^="Tutup"])') as HTMLElement;
    expect(fileTrigger.className).toContain('pr-6');
  });

  test('the strip hairline is an inner layer the tab can cover', () => {
    mount();
    // A `border-b` lives outside the content box, so a tab that reaches the
    // floor could never paint over it.
    const strip = container.querySelector('[role="tablist"]') as HTMLElement;
    const rule = strip.querySelector('[data-panel-strip-rule]') as HTMLElement;
    expect(strip.className).not.toContain('border-b');
    expect(rule).not.toBeNull();
    expect(rule.className).toContain('bottom-0');
  });
});
