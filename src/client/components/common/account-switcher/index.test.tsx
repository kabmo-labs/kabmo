/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The footer's account control opens a roster, and choosing another account
 * asks for the password that switch needs.
 *
 * The surfaces differ — a dropdown on the desktop, a modal on the phone — and
 * the defect this guards is one of them silently losing the roster, or a
 * different account being marked current because the two lists were built
 * separately.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import { AccountSwitcher } from '@/client/components/common/account-switcher';
import { primeAuthState, setAccountList } from '@/client/hooks/ui/auth';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const OWNER = { id: 'root', name: 'Owner', role: 'root' } as const;
const ALICE = { id: 'alice', name: 'Alice', role: 'member' } as const;

let host: HTMLElement;

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost/' }));
  primeAuthState(true, true, OWNER, 2, [OWNER, ALICE]);
  host = document.createElement('div');
  document.body.append(host);
});

afterEach(() => {
  if (host) act(() => render(null, host));
  host.remove();
  primeAuthState(true, false);
  restoreDomGlobals();
});

function mount(surface: 'menu' | 'modal') {
  act(() => render(h(AccountSwitcher, { surface }), host));
}

function trigger(): HTMLButtonElement {
  return host.querySelector('[aria-label="Signed in as Owner. Switch account"]') as HTMLButtonElement;
}

describe('AccountSwitcher', () => {
  test('a one-account install draws no account control', () => {
    primeAuthState(true, true, OWNER, 1, [OWNER]);
    mount('menu');
    expect(trigger()).toBeNull();
    expect(host.textContent).not.toContain('Owner');
    expect(host.querySelector('svg')).toBeNull();
  });

  test('the desktop trigger opens a dropdown roster and asks for the target password', () => {
    mount('menu');
    act(() => trigger().click());

    const panel = document.querySelector('[aria-label="Switch account"]') as HTMLElement | null;
    expect(panel).not.toBeNull();
    // The badge's person matches the footer's 16px controls (sign out, About),
    // not the 14px it shipped with: the account was the one small glyph.
    expect(trigger().querySelector('svg')?.getAttribute('width')).toBe('16');
    const rows = [...(panel?.querySelectorAll('button') ?? [])];
    const ownerRow = rows.find((row) => row.textContent?.includes('Owner'));
    const aliceRow = rows.find((row) => row.textContent?.includes('Alice'));
    expect(ownerRow?.getAttribute('aria-current')).toBe('true');
    expect(aliceRow).toBeTruthy();

    act(() => aliceRow!.click());
    expect(panel?.querySelector('[aria-label="Password for Alice"]')).not.toBeNull();
    expect(panel?.textContent).toContain('Sign in as');
  });

  test('an account created while the page is open joins the roster', () => {
    mount('menu');
    act(() => trigger().click());
    expect(document.querySelector('[aria-label="Switch account"]')?.textContent).not.toContain('Bob');

    act(() => setAccountList([OWNER, ALICE, { id: 'bob', name: 'Bob', role: 'member' }]));
    expect(document.querySelector('[aria-label="Switch account"]')?.textContent).toContain('Bob');
  });

  test('the phone trigger opens the same roster in a modal', () => {
    mount('modal');
    act(() => trigger().click());

    const modal = document.querySelector('[role="dialog"][aria-label="Switch account"]') as HTMLElement | null;
    expect(modal).not.toBeNull();
    expect(modal?.textContent).toContain('Owner');
    expect(modal?.textContent).toContain('Alice');
  });
});
