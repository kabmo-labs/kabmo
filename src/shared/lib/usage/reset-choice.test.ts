/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Saved-reset choice rules: omp 19.8.10 refuses a bare account target when
 * the account holds resets that clear different limits, so the UI must offer
 * the exact `:<credit id>` target and leave unusable credits disabled.
 */

import { describe, expect, test } from 'bun:test';

import {
  isSpendableResetCredit,
  resetCreditChoice,
  resetCreditTarget,
  resetCreditUsable,
} from '@/shared/lib/usage/reset-choice';
import type { UsageResetAccount, UsageResetCredit } from '@/shared/types';

function account(credits: UsageResetCredit[], overrides: Partial<UsageResetAccount> = {}): UsageResetAccount {
  return { provider: 'anthropic', credentialId: 'cred-1', redeemableCount: 2, credits, ...overrides };
}

describe('resetCreditChoice', () => {
  test('no choice when every spendable credit clears the same limits', () => {
    const result = resetCreditChoice(account([
      { id: 'a', clears: ['anthropic:5h'], status: 'available' },
      { id: 'b', clears: ['anthropic:5h'], status: 'available' },
    ]));
    expect(result).toBeUndefined();
  });

  test('returns the spendable credits when they clear different limits', () => {
    const result = resetCreditChoice(account([
      { id: 'a', clears: ['anthropic:5h'], status: 'available', usable: true },
      { id: 'b', clears: ['anthropic:7d'], status: 'available', usable: true },
      { id: 'expired', clears: ['anthropic:5h'], status: 'expired' },
      { id: 'empty', clears: ['anthropic:7d'], remainingCount: 0 },
    ]));
    expect(result?.map((credit) => credit.id)).toEqual(['a', 'b']);
  });
});

describe('reset credit usability and target', () => {
  test('expiry and status gate spendability', () => {
    expect(isSpendableResetCredit({ id: 'x', expiresAt: '2020-01-01T00:00:00.000Z' })).toBe(false);
    expect(isSpendableResetCredit({ id: 'x', expiresAt: '2999-01-01T00:00:00.000Z' })).toBe(true);
    expect(isSpendableResetCredit({ id: 'x', status: 'redeemed' })).toBe(false);
  });

  test('Claude only allows the offered grant', () => {
    const claude = account([{ id: 'next' }, { id: 'other' }], { nextCreditId: 'next' });
    expect(resetCreditUsable(claude, claude.credits[0])).toBe(true);
    expect(resetCreditUsable(claude, claude.credits[1])).toBe(false);
    expect(resetCreditUsable(account([{ id: 'other' }]), { id: 'other' })).toBe(true);
  });

  test('an explicitly unusable credit is disabled', () => {
    expect(resetCreditUsable(account([{ id: 'x', usable: false }]), { id: 'x', usable: false })).toBe(false);
    expect(resetCreditUsable(account([{ id: 'x' }], { redeemableCount: 0 }), { id: 'x' })).toBe(false);
    expect(resetCreditUsable(account([{ id: 'x' }], { error: 'unavailable' }), { id: 'x' })).toBe(false);
  });

  test('the target names the exact credit', () => {
    expect(resetCreditTarget(account([{ id: 'credit-1' }]), { id: 'credit-1' }))
      .toBe('anthropic/cred-1:credit-1');
  });
});
