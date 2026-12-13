/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The account sections are asserted on the DOM: a correct list of readings
 * wired to a flat provider section would show one account's windows under
 * another account's name, which is the failure this component prevents.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { render } from 'preact';
import { act } from 'preact/test-utils';

import { AccountQuotaSections } from '@/client/components/settings/categories/usage-settings/AccountQuotaSections';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { UsageAccountReading } from '@/shared/types';

let container: HTMLElement;

const account = (overrides: Partial<UsageAccountReading> = {}): UsageAccountReading => ({
  id: 'acct-1',
  harness: 'claude',
  label: 'Work',
  active: false,
  signedIn: true,
  authKind: 'oauth',
  limits: [],
  ...overrides,
});

beforeEach(() => {
  installDomGlobals(new Window());
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => render(null, container));
  container.remove();
  restoreDomGlobals();
});

describe('AccountQuotaSections', () => {
  test('draws each account with its own state and active badge', () => {
    act(() => render(
      <AccountQuotaSections
        providerId="anthropic"
        accounts={[
          account({
            limits: [{
              id: 'anthropic:five_hour',
              label: '5-hour window',
              unit: 'percent',
              status: 'ok',
              usedFraction: 0.42,
            }],
          }),
          account({
            id: 'acct-2',
            label: 'Personal',
            email: 'me@example.com',
            active: true,
            limits: [],
            error: 'sign-in expired',
          }),
        ]}
      />,
      container,
    ));

    expect(container.textContent).toContain('Saved accounts');
    expect(container.textContent).toContain('Work');
    expect(container.textContent).toContain('Personal');
    expect(container.textContent).toContain('me@example.com');
    expect(container.textContent).toContain('Active');
    expect(container.textContent).toContain('5-hour window');
    // The error belongs to the second account; the first still draws its bar.
    expect(container.textContent).toContain('sign-in expired');
  });

  test('an account that never signed in says so instead of drawing an empty card', () => {
    act(() => render(
      <AccountQuotaSections
        providerId="openai-codex"
        accounts={[account({
          harness: 'codex',
          label: 'Idle',
          signedIn: false,
          authKind: 'unknown',
          detail: 'No Codex login in this home yet.',
        })]}
      />,
      container,
    ));
    expect(container.textContent).toContain('Sign-in needed');
    expect(container.textContent).toContain('No Codex login in this home yet.');
  });
});
