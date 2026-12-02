/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The agent's plan, keyed by the id the adapter gave it.
 *
 * ACP v2 replaced "one plan per session" with keyed plans, and the adapters
 * use those keys for DIFFERENT lists in the same chat:
 *
 *  - claude's checklist is `plan`, a subagent's checklist is
 *    `plan:<parentToolUseId>`, and an approved ExitPlanMode plan is
 *    `plan-mode[:<review>]`;
 *  - codex's structured plan is `codex-structured-plan`, while a plan-review
 *    document is markdown under its own id.
 *
 * Kabmo's Todos panel renders ONE list. Storing only the last update let a
 * subagent's checklist replace the parent's and let a markdown review clear an
 * items list, so this tracker keeps every plan and selects the checklist:
 * `plan` first, then codex's structured id, then the latest non-subagent items
 * plan. Markdown plans are content, not tasks, and are ignored here.
 *
 * Cursor has no ACP plan at all: its todo state arrives as the
 * `_cursor/update_todos` request (`{todos, merge}`). That request is folded
 * into the same main slot so one live panel serves every harness.
 */

import { normalizeTodoStatus } from '@kabmo-labs/kabmo-app-contracts/todo';

/** The v1 plan, and claude's main checklist, share this slot. */
export const MAIN_PLAN_ID = 'plan';

/** codex-acp's structured Todo list. */
const CODEX_PLAN_ID = 'codex-structured-plan';

const EMPTY: unknown[] = [];

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Cursor's todo state, keyed by the id the request carries. */
interface CursorTask {
  content: string;
  status: unknown;
}

export class AcpPlanTracker {
  private readonly plans = new Map<string, unknown[]>();
  private readonly cursor = new Map<string, CursorTask>();

  /** The one list the Todos panel draws. */
  get entries(): unknown[] {
    return this.select();
  }

  /** Apply a `plan` / `plan_update` / `plan_removed` update. */
  apply(update: Record<string, unknown>): boolean {
    const kind = update.sessionUpdate;
    if (kind === 'plan') {
      const entries = Array.isArray(update.entries) ? update.entries : [];
      return this.replace(MAIN_PLAN_ID, entries);
    }
    if (kind === 'plan_update') {
      const plan = asRecord(update.plan);
      if (!plan || plan.type !== 'items' || !Array.isArray(plan.entries)) return false;
      const planId = typeof plan.planId === 'string' && plan.planId ? plan.planId : MAIN_PLAN_ID;
      return this.replace(planId, plan.entries);
    }
    if (kind === 'plan_removed') {
      const planId = typeof update.planId === 'string' && update.planId ? update.planId : MAIN_PLAN_ID;
      return this.remove(planId);
    }
    return false;
  }

  /**
   * Fold Cursor's `_cursor/update_todos` request into the main slot.
   *
   * `merge: false` replaces the list; `merge: true` upserts by id (the proxy
   * cursor ships uses exactly these fields). Cancelled items stay as
   * `abandoned` so the progress roll-up counts them closed, matching Kabmo's
   * own vocabulary instead of dropping work silently.
   */
  applyCursorUpdate(params: Record<string, unknown>): boolean {
    if (params.merge !== true) this.cursor.clear();
    if (Array.isArray(params.todos)) {
      for (const entry of params.todos) {
        const record = asRecord(entry);
        if (!record) continue;
        const content = typeof record.content === 'string' ? record.content.trim() : '';
        if (!content) continue;
        const id = typeof record.id === 'string' && record.id ? record.id : content;
        this.cursor.set(id, { content, status: record.status });
      }
    }
    const entries = [...this.cursor.values()].map((task) => ({
      content: task.content,
      status: normalizeTodoStatus(task.status),
    }));
    return this.replace(MAIN_PLAN_ID, entries);
  }

  reset(): void {
    this.plans.clear();
    this.cursor.clear();
  }

  private replace(planId: string, entries: unknown[]): boolean {
    const before = this.signature();
    this.plans.set(planId, entries);
    return this.signature() !== before;
  }

  private remove(planId: string): boolean {
    if (!this.plans.has(planId)) return false;
    const before = this.signature();
    this.plans.delete(planId);
    return this.signature() !== before;
  }

  /** The selected list serialized for a cheap equality check. */
  private signature(): string {
    return JSON.stringify(this.select());
  }

  private select(): unknown[] {
    const main = this.plans.get(MAIN_PLAN_ID);
    if (main) return main;
    const codex = this.plans.get(CODEX_PLAN_ID);
    if (codex) return codex;
    let fallback: unknown[] | undefined;
    for (const [planId, entries] of this.plans) {
      // A child's checklist and an approved plan are separate documents; the
      // parent's list must not move when either changes.
      if (planId.startsWith('plan:') || planId.startsWith('plan-mode')) continue;
      fallback = entries;
    }
    if (fallback) return fallback;
    // A chat that only ever announced a child checklist still has one list.
    const first = this.plans.values().next();
    return first.done ? EMPTY : first.value;
  }
}
