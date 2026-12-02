/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * An ACP agent's plan as ONE flat list, with no phases and no checklist text.
 *
 * The slots were measured one adapter at a time:
 *
 *  - `todos` — opencode `todowrite` (`content`), kimi `SetTodoList` (`title`),
 *    hermes/minimax/deepseek `todo_write` (`content`), Gemini `write_todos`
 *    (`description`).
 *  - `plan` — codex `update_plan` (`step`).
 *  - `steps` — antigravity `update_steps` (`title`, status `done`).
 *
 * Reading only `content` left kimi and antigravity with zero rows, so their
 * card fell back to a one-line summary. The label and status are therefore
 * resolved through one table; the card's phase grouping stays in
 * `parser.ts`, which calls this only when the text/omp shapes matched nothing.
 */

import type { TodoItem, TodoPhase } from '@kabmo-labs/kabmo-app-contracts/todo';
import { normalizeTodoStatus } from '@kabmo-labs/kabmo-app-contracts/todo';

/** The keys an adapter may use for one task's label, in measured order. */
const LABEL_KEYS = ['content', 'title', 'description', 'step'] as const;

/** The argument slots that carry a flat list, in the order they are checked. */
const LIST_KEYS = ['todos', 'plan', 'steps'] as const;

function labelOf(entry: Record<string, unknown>): string {
  for (const key of LABEL_KEYS) {
    const value = entry[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

/** The tasks an array slot holds, or undefined when the slot is not an array. */
function tasksOf(value: unknown): TodoItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const tasks: TodoItem[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const content = labelOf(record);
    if (!content) continue;
    tasks.push({ content, status: normalizeTodoStatus(record.status) });
  }
  return tasks;
}

/**
 * The flat list a tool's arguments carry, or undefined when no slot matches.
 *
 * The FIRST slot present wins, even when it is empty: an agent that clears its
 * list sends `todos: []`, and falling through to a stale sibling key would
 * resurrect the list it just cleared.
 */
export function parseFlatTodoList(input: unknown): TodoPhase[] | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
  const record = input as Record<string, unknown>;
  for (const key of LIST_KEYS) {
    const tasks = tasksOf(record[key]);
    if (tasks === undefined) continue;
    return tasks.length > 0 ? [{ name: 'Tasks', tasks }] : undefined;
  }
  return undefined;
}
