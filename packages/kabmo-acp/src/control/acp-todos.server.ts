/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Todos panel for an ACP chat.
 *
 * ACP's `plan` update is the agent's own task list — the same idea omp stores in
 * a `todo` tool result, which the panel reads from a transcript this transport
 * does not write. Mapping it here means the same panel renders both transports
 * instead of saying "the agent never used todos" over a full plan.
 *
 * The spec's entries carry `content` + `status`; priority and unknown statuses
 * are ignored rather than guessed.
 */

import type { SessionTodoState, TodoItem, TodoPhase, TodoStatus } from '@kabmo-labs/kabmo-app-contracts/todo';
import { normalizeTodoStatus } from '@kabmo-labs/kabmo-app-contracts/todo';
import { todoProgress } from '@kabmo-labs/kabmo-app-contracts/todo-snapshot';

function statusOf(record: Record<string, unknown>): TodoStatus {
  // grok has no ACP `cancelled` status, so it stores a dropped task as
  // `completed` with `_meta.cancelled`. Reading only `status` counted that as
  // finished, which is the one direction a progress roll-up must not lose.
  const meta = record._meta ?? record.meta;
  if (meta && typeof meta === 'object' && (meta as Record<string, unknown>).cancelled === true) {
    return 'abandoned';
  }
  return normalizeTodoStatus(record.status);
}

/** Map the agent's plan entries into the payload the Todos panel consumes. */
export function buildAcpTodos(entries: readonly unknown[]): SessionTodoState {
  const tasks: TodoItem[] = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const content = typeof record.content === 'string' ? record.content.trim()
      : typeof record.title === 'string' ? record.title.trim() : '';
    if (!content) continue;
    tasks.push({ content, status: statusOf(record) });
  }
  if (tasks.length === 0) return { snapshot: null, progress: todoProgress([]) };
  const phases: TodoPhase[] = [{ name: 'Plan', tasks }];
  return {
    snapshot: {
      phases,
      sourceEntryId: 'acp-plan',
      source: 'custom',
      updatedAt: new Date().toISOString(),
    },
    progress: todoProgress(phases),
  };
}
