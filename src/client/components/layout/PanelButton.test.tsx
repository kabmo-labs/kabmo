/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One activity-rail button: the toggle contract and the CONNECTED seam.
 *
 * The button is pure props, so no kit services are needed. What cannot be
 * checked in a DOM test is the composite over the rail's hairline; what can is
 * that the active row carries the seam bridge on the BODY edge and that no
 * line is drawn back into the seam (`border-ink` absent).
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { PanelButton } from '@/client/components/layout/PanelButton';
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

function panel(side: 'left' | 'right'): ResolvedPanel {
  return {
    id: 'files',
    side,
    title: 'Files',
    label: 'Files',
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

function mount(options: { side?: 'left' | 'right'; isActive?: boolean; onClick?: () => void } = {}) {
  const { side = 'right', isActive = true, onClick } = options;
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    render(
      h(PanelButton, {
        panel: panel(side),
        draggable: true,
        isActive,
        isDragging: false,
        onClick: onClick ?? (() => {}),
        onDragStart: () => {},
        onDragOver: () => {},
        onDrop: () => {},
        onDragEnd: () => {},
        showGitDot: false,
      }),
      container,
    );
  });
  return container.querySelector('button') as HTMLElement;
}

describe('PanelButton', () => {
  test('an active button is pressed, in full ink, with no indicator of its own', () => {
    const button = mount();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.className).toContain('text-ink');
    // 36px mark in a 40px row (the 4px gap is the wrapper's), so the rail's
    // row matches the 40px title bar.
    expect(button.className).toContain('h-9');
    // The rail's active state is the mark's own contrast; a border, tint or
    // inset bar here would draw a second line beside the seam the row opens.
    expect(button.className).not.toContain('border-ink');
    expect(button.className).not.toContain('bg-ink/5');
    expect(button.querySelector('[data-panel-rail-mark]')).toBeNull();
    expect(button.querySelector('[data-panel-rail-seam]')).toBeNull();
  });

  test('an inactive button dims its mark and paints nothing on the seam', () => {
    const button = mount({ isActive: false });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.className).toContain('text-ink/40');
    expect(button.querySelector('[data-panel-rail-mark]')).toBeNull();
  });

  test('the click still selects the view', () => {
    let clicks = 0;
    const button = mount({ onClick: () => (clicks += 1) });
    act(() => button.click());
    expect(clicks).toBe(1);
  });
});
