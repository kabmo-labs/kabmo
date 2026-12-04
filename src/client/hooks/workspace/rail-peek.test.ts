/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which hovers the rail may turn into a preview, and the one that must wait.
 *
 * A mark press can collapse a column; the pointer is still on that mark, so a
 * preview re-opening the column it just closed would make the click look
 * broken. Everything else here is "no": an open column has nothing to reveal, a
 * touch pointer would flash the panel its tap is about to open, and a drag or
 * an open menu owns the pointer.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { Window } from 'happy-dom';
import { useRailPeek, type RailPeek, type RailPeekArgs } from '@/client/hooks/workspace/rail-peek';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;
let rail: RailPeek;
const calls: string[] = [];

function Probe(args: Omit<RailPeekArgs, 'onPeek' | 'onCancel' | 'onClick'>) {
  rail = useRailPeek({
    ...args,
    onPeek: (panel) => calls.push(`peek:${panel}`),
    onCancel: () => calls.push('cancel'),
    onClick: (panel) => calls.push(`click:${panel}`),
  });
  return h('div', null);
}

function mount(args: Partial<RailPeekArgs> = {}): void {
  act(() =>
    render(
      h(Probe, {
        enabled: true,
        panelOpen: false,
        dragging: false,
        menuOpen: false,
        touch: false,
        ...args,
      }),
      container,
    ),
  );
}

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  container = document.createElement('div');
  document.body.appendChild(container);
  calls.length = 0;
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
});

describe('useRailPeek', () => {
  test('a hover previews only when the column is closed and the pointer can hover', () => {
    mount();
    rail.onRowPointerEnter('git', 'mouse');
    expect(calls).toEqual(['peek:git']);

    calls.length = 0;
    mount({ panelOpen: true });
    rail.onRowPointerEnter('git', 'mouse');

    mount({ touch: true });
    rail.onRowPointerEnter('git', 'mouse');

    mount();
    rail.onRowPointerEnter('git', 'touch');

    mount({ dragging: true });
    rail.onRowPointerEnter('git', 'mouse');

    mount({ menuOpen: true });
    rail.onRowPointerEnter('git', 'mouse');

    mount({ enabled: false });
    rail.onRowPointerEnter('git', 'mouse');

    expect(calls).toEqual([]);
  });

  test('leaving a mark cancels a pending preview', () => {
    mount();
    rail.onRowPointerLeave('git');
    expect(calls).toEqual(['cancel']);
  });

  test('a mark press stands the preview down until the pointer leaves that row', () => {
    mount();
    rail.onClick('git');
    expect(calls).toEqual(['cancel', 'click:git']);

    // The pointer is still on the mark the click closed: no preview.
    calls.length = 0;
    rail.onRowPointerEnter('git', 'mouse');
    expect(calls).toEqual([]);

    // Another row is a fresh target, and leaving the pressed row re-arms it.
    rail.onRowPointerEnter('files', 'mouse');
    expect(calls).toEqual(['peek:files']);

    calls.length = 0;
    rail.onRowPointerLeave('git');
    rail.onRowPointerEnter('git', 'mouse');
    expect(calls).toEqual(['cancel', 'peek:git']);
  });
});
