/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { randomUUID } from 'node:crypto';
import { getDb } from '@/server/db.server';
import {
  BUDGET_PERIODS,
  BUDGET_SCOPE_KINDS,
  budgetAlertMessage,
  evaluateBudget,
  normalizeThresholds,
  periodDayBounds,
  periodKeyFor,
  type BudgetAction,
  type BudgetPeriod,
  type BudgetScopeKind,
} from '@/shared/lib/usage/budget-evaluator';

export interface UsageBudget {
  id: string;
  name: string;
  scopeKind: BudgetScopeKind;
  scopeValue: string;
  period: BudgetPeriod;
  amountUsd: number;
  thresholds: number[];
  action: BudgetAction;
  enabled: boolean;
}

export interface BudgetStatus extends UsageBudget {
  periodKey: string;
  spentUsd: number;
  unpriced: number;
  percent: number;
  level: number;
  paused: boolean;
}

interface BudgetRow {
  id: string;
  name: string;
  scope_kind: string;
  scope_value: string;
  period: string;
  amount_usd: number;
  thresholds: string;
  action: string;
  enabled: number;
}

function toBudget(row: BudgetRow): UsageBudget {
  return {
    id: row.id,
    name: row.name,
    scopeKind: BUDGET_SCOPE_KINDS.includes(row.scope_kind as BudgetScopeKind) ? row.scope_kind as BudgetScopeKind : 'global',
    scopeValue: row.scope_value,
    period: BUDGET_PERIODS.includes(row.period as BudgetPeriod) ? row.period as BudgetPeriod : 'month',
    amountUsd: row.amount_usd,
    thresholds: normalizeThresholds(JSON.parse(row.thresholds || '[]')),
    action: row.action === 'pause' ? 'pause' : 'warn',
    enabled: row.enabled !== 0,
  };
}

export interface BudgetFields {
  name?: string;
  scopeKind: BudgetScopeKind;
  scopeValue: string;
  period: BudgetPeriod;
  amountUsd: number;
  thresholds: number[];
  action: BudgetAction;
  enabled: boolean;
}

export function readBudgetFields(input: Record<string, unknown>): { ok: true; value: BudgetFields } | { ok: false; error: string } {
  const scopeKind = input.scopeKind;
  if (!BUDGET_SCOPE_KINDS.includes(scopeKind as BudgetScopeKind)) {
    return { ok: false, error: 'scopeKind must be global, workspace, provider, model or harness' };
  }
  const scopeValue = typeof input.scopeValue === 'string' ? input.scopeValue.trim() : '';
  if (scopeKind !== 'global' && !scopeValue) return { ok: false, error: 'scopeValue is required for a scoped budget' };
  const period = input.period;
  if (!BUDGET_PERIODS.includes(period as BudgetPeriod)) {
    return { ok: false, error: 'period must be day, week or month' };
  }
  const amountUsd = Number(input.amountUsd);
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) return { ok: false, error: 'amountUsd must be a positive number' };
  const action = input.action === 'pause' ? 'pause' : input.action === undefined || input.action === 'warn' ? 'warn' : null;
  if (!action) return { ok: false, error: 'action must be warn or pause' };
  return {
    ok: true,
    value: {
      name: typeof input.name === 'string' ? input.name.trim().slice(0, 120) : '',
      scopeKind: scopeKind as BudgetScopeKind,
      scopeValue: scopeKind === 'global' ? '' : scopeValue,
      period: period as BudgetPeriod,
      amountUsd,
      thresholds: normalizeThresholds(input.thresholds),
      action,
      enabled: input.enabled !== false,
    },
  };
}

export async function listBudgets(accountId: string): Promise<UsageBudget[]> {
  const db = await getDb();
  const rows = (await db.all(
    'SELECT id, name, scope_kind, scope_value, period, amount_usd, thresholds, action, enabled FROM usage_budgets WHERE account_id = ? ORDER BY created_at DESC',
    [accountId],
  )) as BudgetRow[];
  return rows.map(toBudget);
}

export async function createBudget(accountId: string, fields: BudgetFields): Promise<UsageBudget> {
  const db = await getDb();
  const id = randomUUID();
  const now = Date.now();
  await db.run(
    `INSERT INTO usage_budgets (id, account_id, name, scope_kind, scope_value, period, amount_usd, thresholds, action, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, accountId, fields.name ?? '', fields.scopeKind, fields.scopeValue, fields.period, fields.amountUsd, JSON.stringify(fields.thresholds), fields.action, fields.enabled ? 1 : 0, now, now],
  );
  return { id, name: fields.name ?? '', ...fields };
}

export async function deleteBudget(accountId: string, id: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.run('DELETE FROM usage_budgets WHERE id = ? AND account_id = ?', [id, accountId]);
  if ((result.changes ?? 0) > 0) {
    await db.run('DELETE FROM usage_budget_state WHERE budget_id = ?', [id]);
    await db.run('DELETE FROM usage_budget_alerts WHERE budget_id = ?', [id]);
  }
  return (result.changes ?? 0) > 0;
}

async function spendFor(budget: UsageBudget, fromDay: string | null, toDay: string | null): Promise<{ spentUsd: number; unpriced: number }> {
  const db = await getDb();
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (budget.scopeKind === 'workspace') { where.push('project = ?'); args.push(budget.scopeValue); }
  if (budget.scopeKind === 'provider') { where.push('provider = ?'); args.push(budget.scopeValue); }
  if (budget.scopeKind === 'model') { where.push('model = ?'); args.push(budget.scopeValue); }
  if (budget.scopeKind === 'harness') { where.push('harness = ?'); args.push(budget.scopeValue); }
  if (fromDay && toDay) {
    where.push("(day = '' OR (day >= ? AND day <= ?))");
    args.push(fromDay, toDay);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const row = await db.get<{ spent: number | null; unpriced: number | null }>(
    `SELECT SUM(cost_total) AS spent, SUM(unpriced) AS unpriced FROM usage_rollup ${clause}`,
    args,
  );
  return { spentUsd: row?.spent ?? 0, unpriced: row?.unpriced ?? 0 };
}

/** Evaluate all budgets for one account, persisting edges and alert history. */
export async function evaluateBudgets(accountId: string, now = new Date()): Promise<{ statuses: BudgetStatus[]; newAlerts: number }> {
  const db = await getDb();
  const budgets = (await listBudgets(accountId)).filter((budget) => budget.enabled);
  const statuses: BudgetStatus[] = [];
  let newAlerts = 0;
  for (const budget of budgets) {
    const periodKey = periodKeyFor(budget.period, now);
    const bounds = periodDayBounds(budget.period, periodKey);
    const { spentUsd, unpriced } = await spendFor(budget, bounds?.from ?? null, bounds?.to ?? null);
    const state = await db.get<{ last_level: number }>(
      'SELECT last_level FROM usage_budget_state WHERE budget_id = ? AND period_key = ?',
      [budget.id, periodKey],
    );
    const evaluation = evaluateBudget({
      amountUsd: budget.amountUsd,
      thresholds: budget.thresholds,
      action: budget.action,
      spentUsd,
      unpriced,
      periodKey,
      lastLevel: state?.last_level ?? 0,
    });
    if (evaluation.crossed) {
      const message = budgetAlertMessage(budget, evaluation, spentUsd, unpriced);
      await db.run(
        'INSERT INTO usage_budget_alerts (budget_id, period_key, level, spent_usd, amount_usd, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [budget.id, periodKey, evaluation.level, spentUsd, budget.amountUsd, message, now.getTime()],
      );
      await db.run(
        `INSERT INTO usage_budget_state (budget_id, period_key, last_level, last_notified_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(budget_id, period_key) DO UPDATE SET last_level = excluded.last_level, last_notified_at = excluded.last_notified_at`,
        [budget.id, periodKey, evaluation.level, now.getTime()],
      );
      newAlerts += 1;
    }
    statuses.push({ ...budget, periodKey, spentUsd, unpriced, percent: evaluation.percent, level: evaluation.level, paused: evaluation.paused });
  }
  return { statuses, newAlerts };
}

export async function listBudgetAlerts(accountId: string): Promise<Array<{ id: number; budgetId: string; level: number; message: string; createdAt: number }>> {
  const db = await getDb();
  const rows = (await db.all(
    `SELECT a.id, a.budget_id, a.level, a.message, a.created_at
       FROM usage_budget_alerts a JOIN usage_budgets b ON b.id = a.budget_id
      WHERE b.account_id = ? ORDER BY a.id DESC LIMIT 100`,
    [accountId],
  )) as Array<{ id: number; budget_id: string; level: number; message: string; created_at: number }>;
  return rows.map((row) => ({ id: row.id, budgetId: row.budget_id, level: row.level, message: row.message, createdAt: row.created_at }));
}

/** The explicit pause refusal for a workspace, or null when no rule pauses it. */
export async function pausedBudgetMessage(workspace: string): Promise<string | null> {
  const { statuses } = await evaluateBudgets('root');
  const paused = statuses.find((status) => status.paused && status.scopeKind === 'workspace' && status.scopeValue === workspace);
  if (!paused) return null;
  return `New prompts are paused for ${paused.name || paused.scopeValue}: its ${paused.period} budget of $${paused.amountUsd.toFixed(2)} is spent. Raise the budget or delete the pause rule.`;
}
