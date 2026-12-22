/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The saved-reset section must ask omp to spend the exact credit when one
 * account holds resets that clear different limits; omp 19.8.10 refuses the
 * bare account target for such an account.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { render } from 'preact';
import { act } from 'preact/test-utils';

import { SavedResetsSection } from '@/client/components/settings/categories/usage-settings/SavedResetsSection';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { UsageResetList } from '@/shared/types';

const nativeFetch = Bun.fetch;
let container: HTMLElement;
let list: UsageResetList;
let spent: string[] = [];

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

beforeEach(() => {
  spent = [];
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as { target: string };
      spent.push(body.target);
      return Response.json({ ok: true, message: 'Reset applied.' });
    }
    return Response.json(list);
  }) as unknown as typeof globalThis.fetch;
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => render(null, container));
  container.remove();
  globalThis.fetch = nativeFetch;
});

afterAll(() => {
  restoreDomGlobals();
});

describe('SavedResetsSection', () => {
  test('spends the exact credit when one account holds resets clearing different limits', async () => {
    list = {
      generatedAt: 1,
      accounts: [{
        provider: 'anthropic',
        credentialId: 'cred-1',
        availableCount: 2,
        redeemableCount: 2,
        credits: [
          { id: 'five', title: 'Five hour', clears: ['anthropic:5h'], status: 'available', usable: true },
          { id: 'week', title: 'Weekly', clears: ['anthropic:7d'], status: 'available', usable: true },
        ],
      }],
    };

    act(() => {
      render(<SavedResetsSection />, container);
    });
    await act(async () => {
      for (let i = 0; i < 20 && !container.textContent?.includes('Five hour'); i += 1) {
        await Promise.resolve();
      }
    });

    const buttons = [...container.querySelectorAll('button')];
    const accountButton = buttons.find((button) => button.textContent === 'Spend saved reset');
    const creditButtons = buttons.filter((button) => button.textContent === 'Spend');
    expect(accountButton?.disabled).toBe(true);
    expect(creditButtons).toHaveLength(2);

    act(() => {
      creditButtons[0]?.click();
    });
    expect(spent).toEqual(['anthropic/cred-1:five']);
  });
});
