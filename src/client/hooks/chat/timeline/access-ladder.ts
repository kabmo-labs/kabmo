/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * When an ACP agent's own `mode` ladder IS its access policy.
 *
 * Several adapters publish permission levels through the same `mode` config
 * option Kabmo renders as "Session Mode": claude (`default` / `acceptEdits` /
 * `plan` / `auto` / `bypassPermissions`), codex (`read-only` /
 * `workspace-write` / `agent` / `agent-full-access`), zcode (`plan` / `build` /
 * `edit` / `guarded` / `yolo`), antigravity (`default` / `accept-edits` /
 * `auto` / `plan`), command-code (`default` / `auto-accept` / `plan` /
 * `dont-ask` / `bypass`), qwen, kimi and hermes. Rendering those beside Kabmo's
 * Always ask / Minimal / Full bypass tiers put two contradictory access
 * controls in one composer — picking "Bypass permissions" while Access Control
 * still said "Always ask" was the measured shape.
 *
 * The values are the only signal every adapter shares (ACP has no
 * `permission` category). A ladder is treated as the access ladder when at
 * least two of its values or names use permission vocabulary; the threshold
 * keeps `omp-acp`'s `default` / `plan` pair, opencode's `build` / `plan` /
 * `architect` agents and cursor's `agent` / `ask` / `plan` workflow modes out.
 */

import type { SessionModeState } from '@kabmo-labs/kabmo-harness/session-modes';

/**
 * Substrings of a normalised mode id/name, lowercased and stripped of
 * punctuation so `acceptEdits`, `accept-edits` and `accept_edits` agree.
 *
 * `edit` is here for zcode's bare `edit`; `plan` is deliberately absent — it is
 * a workflow value every ladder may carry and says nothing about permission.
 */
const ACCESS_WORDS = [
  'bypass',
  'permission',
  'accept',
  'auto',
  'manual',
  'guard',
  'yolo',
  'dontask',
  'readonly',
  'workspacewrite',
  'fullaccess',
  'default',
  'edit',
] as const;

function isAccessChoice(choice: { value: string; name: string }): boolean {
  const value = choice.value.toLowerCase().replace(/[^a-z0-9]/g, '');
  const name = choice.name.toLowerCase().replace(/[^a-z0-9]/g, '');
  return ACCESS_WORDS.some((word) => value.includes(word) || name.includes(word));
}

/**
 * The same selector when its values are access policies, else null.
 *
 * A ladder with fewer than two values has nothing to choose, so it cannot be
 * an access CONTROL; the caller draws no control and the agent's default stays.
 */
export function accessLadder(mode: SessionModeState | null | undefined): SessionModeState | null {
  if (!mode || mode.values.length < 2) return null;
  let matches = 0;
  for (const choice of mode.values) {
    if (isAccessChoice(choice)) matches += 1;
    if (matches >= 2) return mode;
  }
  return null;
}
