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
 * Kabmo's Todos panel renders ONE list and the Plan panel renders ONE document.
 * Storing only the last update let a subagent's checklist replace the parent's
 * and let a markdown review clear an items list, so this tracker keeps every
 * plan: `items` plans select the Todos checklist (`plan` first, then codex's
 * structured id, then the latest non-subagent list), and `markdown` plans feed
 * the Plan panel without touching the task list.
 *
 * Cursor has no ACP plan at all: its todo state arrives as the
 * `_cursor/update_todos` request (`{todos, merge}`). That request is folded
 * into the same main slot so one live panel serves every harness.
 */

import { normalizeTodoStatus, todoItemsFromFlatInput } from '@kabmo-labs/kabmo-app-contracts/todo';
import type { SessionPlanFile, SessionPlanState } from '@kabmo-labs/kabmo-app-contracts/plan';
import { resolveToolIdentity } from '@kabmo-labs/kabmo-acp/mapper/tool-identity';
import { toolContentArgs } from '@kabmo-labs/kabmo-acp/mapper/tool-shape';
import { canonicalAgentToolName } from '@kabmo-labs/kabmo-chat/tool/tool-aliases';

/** The v1 plan, and claude's main checklist, share this slot. */
export const MAIN_PLAN_ID = 'plan';

/** codex-acp's structured Todo list. */
const CODEX_PLAN_ID = 'codex-structured-plan';

const EMPTY: unknown[] = [];

/** One markdown plan ACP published (`plan_update` with `type: "markdown"`). */
export interface AcpPlanDocument {
  planId: string;
  content: string;
  updatedAt: number;
}

/** The Plan panel's read budget, the same one the omp artifact reader uses. */
const MAX_PLAN_BYTES = 1024 * 1024;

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
  private readonly documentsById = new Map<string, AcpPlanDocument>();
  private readonly cursor = new Map<string, CursorTask>();

  /** The one list the Todos panel draws. */
  get entries(): unknown[] {
    return this.select();
  }

  /** Every markdown plan, newest first, for the Plan panel. */
  get documents(): AcpPlanDocument[] {
    return [...this.documentsById.values()].sort((a, b) => b.updatedAt - a.updatedAt);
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
      if (!plan) return false;
      const planId = typeof plan.planId === 'string' && plan.planId ? plan.planId : MAIN_PLAN_ID;
      if (plan.type === 'markdown') {
        // A markdown plan is the Plan panel's document, never the task list.
        // Codex also sends an empty content with a `_meta` delta; keep the last
        // full document rather than blanking the panel.
        const content = typeof plan.content === 'string' ? plan.content : '';
        if (!content) return false;
        const current = this.documentsById.get(planId);
        if (current?.content === content) return false;
        this.documentsById.set(planId, { planId, content, updatedAt: Date.now() });
        return true;
      }
      if (plan.type !== 'items' || !Array.isArray(plan.entries)) return false;
      return this.replace(planId, plan.entries);
    }
    if (kind === 'plan_removed') {
      const planId = typeof update.planId === 'string' && update.planId ? update.planId : MAIN_PLAN_ID;
      return this.remove(planId);
    }
    return false;
  }

  /**
   * Fold a todo TOOL CALL into the main slot.
   *
   * Every tool-only adapter (antigravity `update_steps`, opencode `todowrite`,
   * dsh/minimax `todo_write`, kimi `SetTodoList`) sends the complete list as the
   * call's arguments and no ACP plan at all. Without this the card showed the
   * tasks while the Todos panel stayed empty — the reported "only omp has a
   * panel". A status-only update carries no arguments and must not clear it.
   */
  applyToolCall(update: Record<string, unknown>): boolean {
    const identity = resolveToolIdentity(update);
    if (canonicalAgentToolName(identity.name) !== 'todo') return false;
    const args = asRecord(update.rawInput) ?? toolContentArgs(update.content, identity.name);
    if (!args) return false;
    const entries = todoItemsFromFlatInput(args);
    if (entries === undefined) return false;
    return this.replace(MAIN_PLAN_ID, entries);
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
    this.documentsById.clear();
    this.cursor.clear();
  }

  private replace(planId: string, entries: unknown[]): boolean {
    const before = this.signature();
    this.plans.set(planId, entries);
    return this.signature() !== before;
  }

  private remove(planId: string): boolean {
    if (!this.plans.has(planId) && !this.documentsById.has(planId)) return false;
    const before = this.signature();
    this.plans.delete(planId);
    this.documentsById.delete(planId);
    return this.signature() !== before;
  }

  /** The panel-visible state serialized for a cheap equality check. */
  private signature(): string {
    return JSON.stringify({
      entries: this.select(),
      documents: this.documents.map(({ planId, content }) => ({ planId, content })),
    });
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

/** A markdown heading, used as the plan's title in the panel's list. */
function planTitle(doc: AcpPlanDocument): string {
  const heading = /^#\s+(.+)$/m.exec(doc.content)?.[1]?.trim();
  if (heading) return heading;
  return doc.planId === 'plan-mode' ? 'Plan mode' : doc.planId;
}

/**
 * The Plan panel payload for the markdown plans ACP published.
 *
 * ACP has no artifact directory to list; every `plan_update` of type
 * `markdown` is a document keyed by `planId` (claude's approved plan is
 * `plan-mode`, codex's review is its item id). The panel gets one synthetic
 * entry per document, and `plan-mode` is the one it opens on when present.
 */
export function buildAcpPlanState(documents: readonly unknown[]): SessionPlanState {
  const parsed: AcpPlanDocument[] = [];
  for (const value of documents) {
    const record = asRecord(value);
    if (!record || typeof record.planId !== 'string' || typeof record.content !== 'string') continue;
    if (!record.content.trim()) continue;
    parsed.push({
      planId: record.planId,
      content: record.content,
      updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : 0,
    });
  }
  parsed.sort((a, b) => b.updatedAt - a.updatedAt);

  const encoder = new TextEncoder();
  const files: SessionPlanFile[] = [];
  const clamp = new Map<string, { content: string; truncated: boolean }>();
  for (const doc of parsed) {
    const bytes = encoder.encode(doc.content);
    const truncated = bytes.length > MAX_PLAN_BYTES;
    files.push({
      path: `acp://${doc.planId}`,
      title: planTitle(doc),
      modifiedAt: doc.updatedAt,
      bytes: bytes.length,
    });
    clamp.set(doc.planId, {
      content: truncated ? new TextDecoder().decode(bytes.slice(0, MAX_PLAN_BYTES)) : doc.content,
      truncated,
    });
  }

  const currentDoc = parsed.find((doc) => doc.planId === 'plan-mode') ?? parsed[0];
  if (!currentDoc) return { files, current: null, content: null, truncated: false };
  const body = clamp.get(currentDoc.planId);
  return {
    files,
    current: `acp://${currentDoc.planId}`,
    content: body?.content ?? null,
    truncated: body?.truncated ?? false,
  };
}
