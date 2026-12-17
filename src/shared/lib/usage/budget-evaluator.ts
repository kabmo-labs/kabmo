/**
 * @license
 * SPDX-License-Identifier: MIT
 */

export type BudgetScopeKind = 'global' | 'workspace' | 'provider' | 'model' | 'harness';
export type BudgetPeriod = 'day' | 'week' | 'month';
export type BudgetAction = 'warn' | 'pause';

export const BUDGET_SCOPE_KINDS: readonly BudgetScopeKind[] = ['global', 'workspace', 'provider', 'model', 'harness'];
export const BUDGET_PERIODS: readonly BudgetPeriod[] = ['day', 'week', 'month'];

export interface BudgetRuleInput {
  scopeKind: BudgetScopeKind;
  scopeValue: string;
  period: BudgetPeriod;
  amountUsd: number;
  thresholds: number[];
  action: BudgetAction;
}

export interface BudgetEvaluation {
  periodKey: string;
  percent: number;
  level: number;
  crossed: boolean;
  paused: boolean;
}

/** Normalize user thresholds to sorted unique percentages between 1 and 100, always bounded by 100. */
export function normalizeThresholds(raw: unknown): number[] {
  const values = Array.isArray(raw) ? raw : [50, 80, 100];
  const cleaned = values
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0)
    .map((value) => Math.min(100, Math.round(value)));
  const sorted = [...new Set(cleaned)].sort((a, b) => a - b);
  if (sorted.length === 0) return [100];
  if (!sorted.includes(100)) sorted.push(100);
  return sorted;
}

/** A period key in UTC, matching the usage index's YYYY-MM-DD day buckets. */
export function periodKeyFor(period: BudgetPeriod, now: Date): string {
  const iso = now.toISOString();
  if (period === 'day') return iso.slice(0, 10);
  if (period === 'month') return iso.slice(0, 7);
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() - (weekday - 1));
  return day.toISOString().slice(0, 10);
}

/** Inclusive day bounds for a period key, or null for an unbounded scope. */
export function periodDayBounds(period: BudgetPeriod, key: string): { from: string; to: string } | null {
  if (period === 'day') return { from: key, to: key };
  if (period === 'month') return { from: `${key}-01`, to: `${key}-31` };
  const start = new Date(`${key}T00:00:00.000Z`);
  if (Number.isNaN(start.getTime())) return null;
  start.setUTCDate(start.getUTCDate() + 6);
  return { from: key, to: start.toISOString().slice(0, 10) };
}

/** Edge-triggered threshold evaluation. Unpriced records never count as zero. */
export function evaluateBudget(input: {
  amountUsd: number;
  thresholds: number[];
  action: BudgetAction;
  spentUsd: number;
  unpriced: number;
  periodKey: string;
  lastLevel: number;
}): BudgetEvaluation {
  const percent = input.amountUsd > 0 ? (input.spentUsd / input.amountUsd) * 100 : 0;
  const thresholds = normalizeThresholds(input.thresholds);
  let level = 0;
  for (const threshold of thresholds) {
    if (percent >= threshold) level += 1;
  }
  const crossed = level > input.lastLevel;
  const reachedFull = percent >= 100 || level >= thresholds.length;
  return {
    periodKey: input.periodKey,
    percent,
    level,
    crossed,
    paused: input.action === 'pause' && reachedFull,
  };
}

/** Human sentence for an alert row; names unpriced records when they exist. */
export function budgetAlertMessage(rule: {
  name?: string;
  scopeKind: BudgetScopeKind;
  scopeValue: string;
  amountUsd: number;
}, evaluation: BudgetEvaluation, spentUsd: number, unpriced: number): string {
  const label = rule.name?.trim() || `${rule.scopeKind}${rule.scopeValue ? ` ${rule.scopeValue}` : ''}`;
  const percent = Math.round(evaluation.percent);
  const unpricedNote = unpriced > 0 ? ` (${unpriced} unpriced record${unpriced === 1 ? '' : 's'} not counted)` : '';
  return `Budget "${label}" at ${percent}%: $${spentUsd.toFixed(2)} of $${rule.amountUsd.toFixed(2)}${unpricedNote}.`;
}
