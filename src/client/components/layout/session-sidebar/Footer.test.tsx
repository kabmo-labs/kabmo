/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The desktop footer's version stamp.
 *
 * The phone footer has always shown `v<version>`; the desktop strip did not, so
 * the same build reported its version in one layout and not the other. This
 * pins the stamp and the fact that it survives the update pill appearing beside
 * it — the pill is conditional, and a right-hand group that only exists when
 * there is an update would drop the version on every up-to-date build.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import packageJson from '@/../package.json';
import { SessionSidebarFooter } from '@/client/components/layout/session-sidebar/Footer';
import { LeftBar } from '@/client/components/layout/left-bar';
import { CONTROL_BOX } from '@/client/lib/ui/control-plate';
import { primeKabmoSettings } from '@/shared/lib/settings/client';
import { primeAuthState } from '@/client/hooks/ui/auth';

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

async function mount(node: preact.ComponentChild) {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(node, container);
  });
  return container;
}

const noop = () => {};

describe('desktop session sidebar footer', () => {
  test('hides the owner badge and label when no other account exists, keeping sign out', async () => {
    primeAuthState(true, true, { id: 'root', name: 'Owner', role: 'root' }, 1, [
      { id: 'root', name: 'Owner', role: 'root' },
    ]);
    const el = await mount(h(SessionSidebarFooter, { onSettings: noop, onKeyBindings: noop, onInfo: noop }));
    expect(el.textContent).not.toContain('Owner');
    expect(el.querySelector('[aria-label="Signed in as Owner"]')).toBeNull();
    expect(el.querySelector('button[aria-label="Sign out"]')).toBeTruthy();
    expect(el.textContent).toContain(`v${packageJson.version}`);
    primeAuthState(true, false);
  });

  test('keeps the version and update beside About when a member account exists', async () => {
    primeAuthState(true, true, { id: 'root', name: 'Owner', role: 'root' }, 2, [
      { id: 'root', name: 'Owner', role: 'root' },
      { id: 'alice', name: 'Alice', role: 'member' },
    ]);
    const el = await mount(h(SessionSidebarFooter, {
      onSettings: noop, onKeyBindings: noop, onInfo: noop, updateAvailable: true, onUpdateClick: noop,
    }));
    const text = el.textContent ?? '';
    expect(text.indexOf(`v${packageJson.version}`)).toBeLessThan(text.indexOf('Owner'));
    primeAuthState(true, false);
  });

  test('draws the build version with no update pending, at every width', async () => {
    const el = await mount(h(SessionSidebarFooter, { onSettings: noop, onKeyBindings: noop, onInfo: noop }));
    expect(el.textContent).toContain(`v${packageJson.version}`);
    expect(el.textContent).not.toContain('update');
    // The stamp has the account label's priority: it truncates with the row,
    // never hides behind a width gate while the name is still drawn.
    const version = [...el.querySelectorAll('span')].find((span) => span.textContent === `v${packageJson.version}`);
    expect(version?.className).not.toContain('hidden');
    // The stamp rides the footer's 12px line (`leading-4`) with the 10px
    // glyphs inside it. Centred on its own 10px line box, it sat a pixel above
    // the labels and icons beside it, so `About v0.63.0` read as two lines.
    expect(version?.className).toContain('leading-4');
    expect(version?.firstElementChild?.className).toContain('font-mono');
  });

  test('stays one icon-first row and keeps the account name instead of hiding it', async () => {
    primeAuthState(true, true, { id: 'root', name: 'Owner', role: 'root' }, 2, [
      { id: 'root', name: 'Owner', role: 'root' },
      { id: 'alice', name: 'Alice', role: 'member' },
    ]);
    const el = await mount(h(SessionSidebarFooter, { onSettings: noop, onKeyBindings: noop, onInfo: noop }));
    const row = el.firstElementChild as HTMLElement;
    expect(row.className).toContain('@container');
    expect(row.className).toContain('flex-nowrap');
    expect(row.className).not.toContain('flex-wrap');
    // The account is part of the strip at every sidebar width; the name
    // truncates rather than disappearing.
    const name = el.querySelector('[aria-label^="Signed in as Owner"] span');
    expect(name?.textContent).toBe('Owner');
    expect(name?.className).not.toContain('hidden');
    expect(name?.className).toContain('truncate');
    expect((el.firstElementChild?.textContent ?? '').length).toBeGreaterThan(0);
    primeAuthState(true, false);
  });

  test('keeps the version beside the update pill', async () => {
    const el = await mount(
      h(SessionSidebarFooter, { onSettings: noop, onKeyBindings: noop, onInfo: noop, updateAvailable: true, onUpdateClick: noop }),
    );
    expect(el.textContent).toContain(`v${packageJson.version}`);
    expect(el.textContent).toContain('update');
    // The narrow form is the same control; only the word is hidden by CSS.
    expect(el.querySelector('button[aria-label="Update available"]')).toBeTruthy();
  });

  // The layout switch lives in the footer on BOTH layouts: the phone draws
  // "Desktop" here, so the desktop's "mobile view" is the mirror control in the
  // same slot rather than a button in the top navbar.
  test('draws the layout switch only when the caller offers one', async () => {
    const without = await mount(h(SessionSidebarFooter, { onSettings: noop, onKeyBindings: noop, onInfo: noop }));
    expect(without.querySelector('button[aria-label="Switch to mobile view"]')).toBeNull();

    render(null, without);
    without.remove();

    let presses = 0;
    const withSwitch = await mount(
      h(SessionSidebarFooter, { onSettings: noop, onKeyBindings: noop, onInfo: noop, onMobileToggle: () => { presses += 1; } }),
    );
    const control = withSwitch.querySelector('button[aria-label="Switch to mobile view"]') as HTMLElement | null;
    expect(control).toBeTruthy();
    control!.click();
    expect(presses).toBe(1);
  });

  /**
   * Sign out sits on the sidebar header's own axis. The left bar's toggle is a
   * 44px rail row at `pr-1`, so its centre is 26px inside the card; a 28px
   * control at the footer row's `px-3` lands on the same 26px. The old `p-1`
   * box was 24px, which put sign out 2px left of the toggle above it.
   */
  test('puts sign out on the sidebar toggle’s axis', async () => {
    primeKabmoSettings({});
    primeAuthState(true, true, { id: 'root', name: 'Owner', role: 'root' }, 1, [
      { id: 'root', name: 'Owner', role: 'root' },
    ]);
    const el = await mount(
      h('div', null, [
        h(LeftBar, { showLeftPanel: true, chatHidden: false, onToggleLeftPanel: noop }),
        h(SessionSidebarFooter, { onSettings: noop, onKeyBindings: noop, onInfo: noop }),
      ]),
    );

    const toggle = el.querySelector('button[aria-label^="Collapse Sidebar"]') as HTMLElement;
    const signOut = el.querySelector('button[aria-label="Sign out"]') as HTMLElement;
    expect(signOut.className).toContain(CONTROL_BOX.desktop);
    // The bar's own inset and row width are the other half of the alignment.
    expect(toggle.className).toContain('w-11');
    expect((toggle.parentElement as HTMLElement).className).toContain('pr-1');
    expect((signOut.parentElement?.parentElement as HTMLElement).className).toContain('px-3');
    primeAuthState(true, false);
  });
});
