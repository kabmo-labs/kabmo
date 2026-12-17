/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { evaluateBudgets } from '@/server/lib/usage/budget.server';

const INTERVAL_MS = 15 * 60 * 1000;

declare global {
  // eslint-disable-next-line no-var
  var __kabmoBudgetRuntimeTimer: ReturnType<typeof setInterval> | undefined;
}

/** Start the periodic budget evaluation once per process. */
export function startBudgetRuntime(): void {
  if (globalThis.__kabmoBudgetRuntimeTimer !== undefined) return;
  globalThis.__kabmoBudgetRuntimeTimer = setInterval(() => {
    void evaluateBudgets('root').catch(() => {});
  }, INTERVAL_MS);
  globalThis.__kabmoBudgetRuntimeTimer.unref?.();
  void evaluateBudgets('root').catch(() => {});
}

export function stopBudgetRuntime(): void {
  clearInterval(globalThis.__kabmoBudgetRuntimeTimer);
  globalThis.__kabmoBudgetRuntimeTimer = undefined;
}
