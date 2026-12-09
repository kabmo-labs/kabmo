/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone footer's width priority.
 *
 * The action labels are gated by width, and the account name used to share
 * that gate — so a phone narrow enough to drop the labels also lost the one
 * fact the footer exists to state: who this browser is signed in as. The name
 * now survives every width and truncates instead, while the labels stay
 * behind their breakpoint.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import { MobileSessionFooter } from '@/client/components/mobile/mobile-session-sidebar/Footer';
import { MobileSessionHeader } from '@/client/components/mobile/mobile-session-sidebar/Header';
import { CONTROL_BOX } from '@/client/lib/ui/control-plate';
import { primeAuthState } from '@/client/hooks/ui/auth';

const DOM_GLOBALS = [
  'window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement',
  'Event', 'MouseEvent', 'KeyboardEvent',
] as const;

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
  primeAuthState(true, false);
});

async function mount(node: preact.ComponentChild) {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(node, container);
  });
  return container;
}

function footer() {
  return h(MobileSessionFooter, { onSettings: () => {}, onKeyBindings: () => {}, onAbout: () => {} });
}

describe('mobile session sidebar footer', () => {
  test('keeps the signed-in account name outside the action-label breakpoint', async () => {
    primeAuthState(true, true, { id: 'root', name: 'Wijanarko Putra Rajeb', role: 'root' }, 2, [
      { id: 'root', name: 'Wijanarko Putra Rajeb', role: 'root' },
      { id: 'alice', name: 'Alice', role: 'member' },
    ]);
    const el = await mount(footer());

    const name = el.querySelector('[aria-label^="Signed in as Wijanarko Putra Rajeb"] span');
    expect(name?.textContent).toBe('Wijanarko Putra Rajeb');
    // The defect: `hidden @[600px]:inline` took the name with the labels on a
    // phone. The account must stay in the row and shrink instead.
    expect(name!.className).not.toContain('hidden');
    expect(name!.className).toContain('truncate');
  });

  test('keeps the version to the right of About, not beside sign out', async () => {
    primeAuthState(true, true, { id: 'root', name: 'Owner', role: 'root' }, 2, [
      { id: 'root', name: 'Owner', role: 'root' },
      { id: 'alice', name: 'Alice', role: 'member' },
    ]);
    const el = await mount(footer());
    const text = el.textContent ?? '';
    const version = text.match(/v\d+\.\d+\.\d+/)?.[0];
    expect(version).toBeTruthy();
    expect(text.indexOf('About')).toBeLessThan(text.indexOf(version!));
    expect(text.indexOf(version!)).toBeLessThan(text.indexOf('Owner'));
    const stamp = [...el.querySelectorAll('span')].find((span) => span.textContent === version);
    expect(stamp?.className).not.toContain('hidden');
  });

  test('draws no account mark or name on a one-account install', async () => {
    primeAuthState(true, true, { id: 'root', name: 'Owner', role: 'root' }, 1, [
      { id: 'root', name: 'Owner', role: 'root' },
    ]);
    const el = await mount(footer());
    expect(el.textContent).not.toContain('Owner');
    expect(el.querySelector('[aria-label^="Signed in as"]')).toBeNull();
  });

  test('gates the action labels on the room the account leaves behind', async () => {
    const el = await mount(footer());

    const settings = el.querySelector('button[aria-label="Settings"]');
    const labelGroup = settings?.parentElement;
    // The labels query the ACTION cluster, not the window: the account name
    // takes its width before the cluster is measured, which is what lets the
    // name win when the two cannot both fit.
    expect(labelGroup?.className).toContain('@container');
    expect(labelGroup?.className).toContain('flex-1');

    for (const [buttonName, label] of [
      ['Settings', 'Settings'],
      ['Keyboard shortcuts', 'Keys'],
      ['About Kabmo', 'About'],
    ] as const) {
      const span = el.querySelector(`button[aria-label="${buttonName}"] span`);
      expect(span?.textContent).toBe(label);
      expect(span?.className).toContain('@[390px]:inline');
    }
  });

  /**
   * The two trailing controls of the drawer — the header's close X and the
   * footer's sign out — have to sit on one vertical axis. Both rows inset by
   * `px-3`, so the shared 36px plate is what puts each glyph centre 30px from
   * the card edge; the footer's old `p-1` box (24px) centred sign out at 24px,
   * 6px to the left of the X above it.
   */
  test('puts sign out on the drawer close button’s plate', async () => {
    primeAuthState(true, true, { id: 'root', name: 'Owner', role: 'root' }, 1, [
      { id: 'root', name: 'Owner', role: 'root' },
    ]);
    const el = await mount(
      h('div', null, [
        h(MobileSessionHeader, { onClose: () => {} }),
        h(MobileSessionFooter, { onSettings: () => {}, onKeyBindings: () => {}, onAbout: () => {} }),
      ]),
    );

    const close = el.querySelector('button[aria-label="Close sidebar"]') as HTMLElement;
    const signOut = el.querySelector('button[aria-label="Sign out"]') as HTMLElement;
    expect(close.className).toContain(CONTROL_BOX.mobile);
    expect(signOut.className).toContain(CONTROL_BOX.mobile);
    // The rows are the other half of the fact: same plate, same inset, same axis.
    expect((close.parentElement?.parentElement as HTMLElement).className).toContain('px-3');
    expect((signOut.parentElement?.parentElement as HTMLElement).className).toContain('px-3');
  });
});
