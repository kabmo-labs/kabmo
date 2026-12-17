/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import type { BudgetAction, BudgetPeriod, BudgetScopeKind } from '@/shared/lib/usage/budget-evaluator';

interface BudgetStatus {
  id: string;
  name: string;
  scopeKind: BudgetScopeKind;
  scopeValue: string;
  period: BudgetPeriod;
  amountUsd: number;
  thresholds: number[];
  action: BudgetAction;
  enabled: boolean;
  spentUsd: number;
  unpriced: number;
  percent: number;
  paused: boolean;
}

interface BudgetAlert {
  id: number;
  budgetId: string;
  level: number;
  message: string;
  createdAt: number;
}

const inputClass = 'rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-xs text-ink';

/** Settings → Budgets: create, inspect and remove spending or quota-style limits. */
export function BudgetSettings() {
  const [budgets, setBudgets] = useState<BudgetStatus[]>([]);
  const [alerts, setAlerts] = useState<BudgetAlert[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [scopeKind, setScopeKind] = useState<BudgetScopeKind>('global');
  const [scopeValue, setScopeValue] = useState('');
  const [period, setPeriod] = useState<BudgetPeriod>('month');
  const [amount, setAmount] = useState('20');
  const [action, setAction] = useState<BudgetAction>('warn');

  const read = useCallback(async () => {
    try {
      const response = await fetch('/api/usage-budgets');
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Failed to load budgets.');
      setBudgets(data.budgets ?? []);
      setAlerts(data.alerts ?? []);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  useEffect(() => {
    void read();
  }, [read]);

  const create = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch('/api/usage-budgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, scopeKind, scopeValue, period, amountUsd: Number(amount), action }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Failed to create the budget.');
      setBudgets(data.budgets ?? []);
      setAlerts(data.alerts ?? []);
      setName('');
      setScopeValue('');
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }, [action, amount, name, period, scopeKind, scopeValue]);

  const remove = useCallback(async (id: string) => {
    const response = await fetch(`/api/usage-budgets/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(typeof data.error === 'string' ? data.error : 'Failed to delete the budget.');
      return;
    }
    setBudgets(data.budgets ?? []);
    setAlerts(data.alerts ?? []);
  }, []);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <p className="text-[11px] leading-relaxed text-ink/60">
        Budgets read the local usage index and evaluate server-side. Warn is the default; pause only refuses new prompts when a rule reaches 100%.
      </p>
      {error && <p className="rounded-lg border border-ink/10 bg-ink/[0.03] px-3 py-2 text-[11px] text-ink/70">{error}</p>}
      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">New budget</header>
        <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2">
          <input aria-label="Budget name" placeholder="Name" value={name} onInput={(e) => setName(e.currentTarget.value)} className={inputClass} />
          <input aria-label="Budget amount" type="number" min="0.01" step="0.01" placeholder="Amount USD" value={amount} onInput={(e) => setAmount(e.currentTarget.value)} className={inputClass} />
          <select aria-label="Budget scope" value={scopeKind} onChange={(e) => setScopeKind(e.currentTarget.value as BudgetScopeKind)} className={inputClass}>
            <option value="global">Global</option>
            <option value="workspace">Workspace</option>
            <option value="provider">Provider</option>
            <option value="model">Model</option>
            <option value="harness">Harness</option>
          </select>
          <input
            aria-label="Budget scope value"
            placeholder="Scope value (workspace path, provider…)"
            disabled={scopeKind === 'global'}
            value={scopeValue}
            onInput={(e) => setScopeValue(e.currentTarget.value)}
            className={inputClass}
          />
          <select aria-label="Budget period" value={period} onChange={(e) => setPeriod(e.currentTarget.value as BudgetPeriod)} className={inputClass}>
            <option value="day">Day</option>
            <option value="week">Week</option>
            <option value="month">Month</option>
          </select>
          <select aria-label="Budget action" value={action} onChange={(e) => setAction(e.currentTarget.value as BudgetAction)} className={inputClass}>
            <option value="warn">Warn only</option>
            <option value="pause">Pause new prompts at 100%</option>
          </select>
          <button
            type="button"
            disabled={busy || !(Number(amount) > 0) || (scopeKind !== 'global' && !scopeValue.trim())}
            onClick={() => void create()}
            className="justify-self-start rounded-md border border-ink/20 px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Create budget'}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">Budgets</header>
        {budgets.length === 0 ? (
          <p className="px-4 py-6 text-[11px] text-ink/60">No budgets yet.</p>
        ) : (
          <ul className="divide-y divide-ink/10">
            {budgets.map((budget) => (
              <li key={budget.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 text-xs text-ink">
                  <div className="font-medium">
                    {budget.name || `${budget.scopeKind}${budget.scopeValue ? ` ${budget.scopeValue}` : ''}`}
                    <span className="ml-2 text-[10px] text-ink/55">{budget.period === 'day' ? 'Daily' : budget.period === 'week' ? 'Weekly' : 'Monthly'}</span>
                  </div>
                  <div className="text-[11px] text-ink/65">
                    ${budget.spentUsd.toFixed(2)} / ${budget.amountUsd.toFixed(2)} · {Math.round(budget.percent)}%
                    {budget.unpriced > 0 ? ` · ${budget.unpriced} unpriced` : ''}
                    {budget.paused ? ' · paused' : ''}
                  </div>
                </div>
                <button type="button" onClick={() => void remove(budget.id)} className="text-[11px] text-ink/60">Delete</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">Recent alerts</header>
        {alerts.length === 0 ? (
          <p className="px-4 py-6 text-[11px] text-ink/60">No budget alerts yet.</p>
        ) : (
          <ul className="divide-y divide-ink/10">
            {alerts.map((alert) => (
              <li key={alert.id} className="px-4 py-2 text-[11px] text-ink/70">{alert.message}</li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
