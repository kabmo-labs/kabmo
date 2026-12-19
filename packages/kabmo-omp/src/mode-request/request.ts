/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Kabmo's plan/goal control channel.
 *
 * Every mode action is an ordinary `/kabmo-mode <scope> <action> [json]`
 * prompt sent to the live child, where Kabmo-owned extension executes it
 * locally. Three properties make that the right transport, and all three are
 * measured rather than assumed:
 *
 *  - it reaches the live `AgentSession`, which no RPC verb does for either
 *    mode;
 *  - it costs no transcript: the command answers `agentInvoked: false` and
 *    writes no user message, so toggling Plan five times leaves no bubbles;
 *  - it needs no respawn. The extension re-applies both flags in-process, so a
 *    live session is re-targeted instantly — unlike `--approval-mode`, which is
 *    a spawn-time flag and forces the destroy-and-respawn dance.
 *
 * The payload is JSON because an objective is free-form text: spaces,
 * punctuation and newlines all have to survive one line of prompt.
 */

import { isRecord } from '@kabmo-labs/kabmo-guards';
import { KABMO_MODE_COMMAND,
LEGACY_MODE_COMMAND_TYPE,
MODE_COMMAND_TYPE,
type KabmoModeSelection, } from '@kabmo-labs/kabmo-omp/mode/types';

export type ModeScope = 'plan' | 'goal';

export interface ModeRequest {
  scope: ModeScope;
  action: string;
  payload?: Record<string, unknown>;
}

/** The command type a mode request travels as.
 *
 *  The name lives in the shared vocabulary (`@kabmo-labs/kabmo-omp/mode/types`)
 *  because BOTH ends need it: the client posts it and the route matches it, and
 *  two declarations would let a rename ship on one side only.
 *
 *  `kabmo_mode` is what this build sends; `chamber_mode` is the pre-rename
 *  spelling and is still ACCEPTED, because a tab that loaded before a restart
 *  keeps posting the old name until it reloads, and a rejected request there
 *  reads as a dead Plan/Goal button. That legacy name is an external
 *  compatibility requirement (a browser tab this build does not control),
 *  which is why it survives the rename */
export { LEGACY_MODE_COMMAND_TYPE, MODE_COMMAND_TYPE };

/** Whether a command body's `type` names a mode request, under either spelling. */
export function isModeCommandType(type: unknown): boolean {
  return type === MODE_COMMAND_TYPE || type === LEGACY_MODE_COMMAND_TYPE;
}

/** Parse a mode request body. Returns null when the shape is wrong,
 *  so the route answers a 400 instead of forwarding a command the extension
 *  would reject with a notice. */
export function parseModeRequest(body: Record<string, unknown>): ModeRequest | null {
  const scope = body.scope;
  const action = body.action;
  if (scope !== 'plan' && scope !== 'goal') return null;
  if (typeof action !== 'string' || !action.trim()) return null;
  const payload = isRecord(body.payload) ? body.payload : undefined;
  return { scope, action: action.trim(), payload };
}

/** Render the prompt that carries a mode request to the extension.
 *
 *  One line, always: the command token ends at the first whitespace run, and a
 *  newline inside the JSON would end the prompt's argument region instead of
 *  the string it belongs to. `JSON.stringify` escapes newlines, which is the
 *  whole reason the payload is JSON rather than `key=value` pairs. */
export function modeCommandPrompt(request: ModeRequest): string {
  const payload = request.payload && Object.keys(request.payload).length > 0 ? ` ${JSON.stringify(request.payload)}` : '';
  return `/${KABMO_MODE_COMMAND} ${request.scope} ${request.action}${payload}`;
}

/** Rewrite a typed `/plan …` prompt to the extension's mode command, or
 *  `null` when the text is not `/plan`.
 *
 *  omp 19.8.3 added a text-mode `/plan` builtin (`handle`), which the RPC
 *  prompt path dispatches BEFORE `session.prompt()` and therefore before the
 *  extension's own `plan` alias. Its `RpcPlanController` owns a separate plan
 *  state and review flow, so a typed `/plan` would bypass Kabmo's plan review
 *  and the composer's toggle. The dispatcher rewrites the prompt first: `/plan`
 *  toggles, `/plan on` / `/plan off` set the mode, and `/plan <task>` enters
 *  plan mode and sends the task as its first turn (omp's own 19.8.3 syntax). */
export function planCommandPrompt(text: string): string | null {
  const match = /^\s*\/plan(?=$|[\s:])([\s\S]*)$/i.exec(text);
  if (!match) return null;
  const args = (match[1] ?? '').replace(/^[\s:]+/, '').trim();
  if (!args) return modeCommandPrompt({ scope: 'plan', action: 'toggle' });
  const verb = args.toLowerCase();
  if (verb === 'on' || verb === 'off') return modeCommandPrompt({ scope: 'plan', action: verb });
  return modeCommandPrompt({ scope: 'plan', action: 'on', payload: { objective: args } });
}

/** A selection parsed from a client request body. Absent flags mean "off", so
 *  a partial body can never silently leave a mode on. */
export function parseModeSelection(body: Record<string, unknown>): KabmoModeSelection {
  return { plan: body.plan === true, goal: body.goal === true };
}

/** The extension's mode-selection env value for a selection. */
export function modeEnvValue(selection: KabmoModeSelection): string {
  return [selection.plan ? 'plan' : '', selection.goal ? 'goal' : ''].filter(Boolean).join(',');
}

/** The selection a mode-selection env value describes — the inverse of
 *  `modeEnvValue`, kept beside it so the two spellings of the format cannot
 *  drift. An absent or empty value is the empty selection, which is what a
 *  prewarmed child carries. */
export function selectionFromModeEnvValue(value: string | undefined): KabmoModeSelection {
  const parts = (value ?? '').split(',');
  return { plan: parts.includes('plan'), goal: parts.includes('goal') };
}
