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
 * card fell back to a one-line summary. The label and status table lives in the
 * contracts package, shared with the Todos panel's tracker.
 */

import type { TodoPhase } from '@kabmo-labs/kabmo-app-contracts/todo';
import { todoItemsFromFlatInput } from '@kabmo-labs/kabmo-app-contracts/todo';

/** The flat list a tool's arguments carry, as the card's one phase. */
export function parseFlatTodoList(input: unknown): TodoPhase[] | undefined {
  const tasks = todoItemsFromFlatInput(input);
  return tasks && tasks.length > 0 ? [{ name: 'Tasks', tasks }] : undefined;
}
