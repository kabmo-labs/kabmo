/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  budgetAlertMessage,
  evaluateBudget,
  normalizeThresholds,
  periodDayBounds,
  periodKeyFor,
} from '@/shared/lib/usage/budget-evaluator';

describe('budget evaluator', () => {
  test('normalizes thresholds and always includes 100', () => {
    expect(normalizeThresholds([90, 50, 50, 0, -2])).toEqual([50, 90, 100]);
    expect(normalizeThresholds([])).toEqual([100]);
  });

  test('edge-triggers crossed levels and pauses only on opt-in action at 100%', () => {
    const base = {
      amountUsd: 20,
      thresholds: [50, 80, 100],
      action: 'warn' as const,
      unpriced: 0,
      periodKey: '2026-12',
    };
    expect(evaluateBudget({ ...base, spentUsd: 9, lastLevel: 0 }).level).toBe(0);
    expect(evaluateBudget({ ...base, spentUsd: 10, lastLevel: 0 })).toMatchObject({ level: 1, crossed: true, paused: false });
    expect(evaluateBudget({ ...base, spentUsd: 10, lastLevel: 1 }).crossed).toBe(false);
    expect(evaluateBudget({ ...base, spentUsd: 20, lastLevel: 2, action: 'pause' })).toMatchObject({ level: 3, crossed: true, paused: true });
    expect(evaluateBudget({ ...base, spentUsd: 20, lastLevel: 2, action: 'warn' }).paused).toBe(false);
  });

  test('period keys and bounds are deterministic UTC windows', () => {
    const now = new Date('2026-12-17T12:00:00.000Z');
    expect(periodKeyFor('day', now)).toBe('2026-12-17');
    expect(periodKeyFor('month', now)).toBe('2026-12');
    expect(periodKeyFor('week', now)).toBe('2026-12-14');
    expect(periodDayBounds('week', '2026-12-14')).toEqual({ from: '2026-12-14', to: '2026-12-20' });
  });

  test('alert sentence reports unpriced records instead of treating them as free', () => {
    const evaluation = evaluateBudget({
      amountUsd: 20, thresholds: [50], action: 'warn', spentUsd: 10, unpriced: 2, periodKey: '2026-12', lastLevel: 0,
    });
    expect(budgetAlertMessage({ name: 'Team', scopeKind: 'global', scopeValue: '', amountUsd: 20 }, evaluation, 10, 2))
      .toContain('2 unpriced records not counted');
  });
});
