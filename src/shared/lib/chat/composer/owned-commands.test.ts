/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The TUI-only guard vs the commands Kabmo now owns.
 *
 * Kabmo drives `/plan` and `/goal` through its own extension inside the child,
 * so both are real commands even though older omp builds only implement them
 * in the TUI (19.8.3 adds a text-mode `/plan`, which Kabmo still rewrites onto
 * its mode channel). The two lists have to agree: a name that moved into
 * `KABMO_COMMANDS` without leaving `TUI_ONLY_SLASH_COMMANDS` would be refused
 * by the very guard that exists to protect it.
 */

import { describe, expect, test } from 'bun:test';
import {
  KABMO_OWNED_SLASH_COMMANDS,
  TUI_ONLY_SLASH_COMMANDS,
  isTuiOnlySlashCommand,
} from '@kabmo-labs/kabmo-omp/rpc-commands/tui-only';
import { KABMO_COMMANDS } from '@/shared/lib/chat/composer/trigger';

describe('chamber-owned slash commands', () => {
  test('every Kabmo command is exempt from the TUI-only refusal', () => {
    for (const command of KABMO_COMMANDS) {
      expect(isTuiOnlySlashCommand(`/${command.name}`)).toBe(false);
    }
  });

  test('the exemption set lists exactly the catalog, so neither drifts silently', () => {
    // The set lives in the commands package (the server imports it, so it may
    // not load the client catalog). This assertion is what keeps the two in
    // step: a name added to KABMO_COMMANDS without a row there fails HERE.
    expect(Object.keys(KABMO_OWNED_SLASH_COMMANDS).sort()).toEqual(
      KABMO_COMMANDS.map((c) => c.name.toLowerCase()).sort(),
    );
  });

  test('plan and goal are no longer in the refusal table', () => {
    // Leaving them there is the failure this pins: the guard would refuse a
    // command the extension answers.
    expect(TUI_ONLY_SLASH_COMMANDS.plan).toBeUndefined();
    expect(TUI_ONLY_SLASH_COMMANDS.goal).toBeUndefined();
  });

  test('the commands with no extension counterpart stay refused', () => {
    expect(isTuiOnlySlashCommand('/clear')).toBe(true);
    // omp 19.8.7 gave `/guided-goal` a text-mode handle, so it is no longer
    // guarded; Kabmo forwards it to omp's own RPC goal controller.
    expect(isTuiOnlySlashCommand('/guided-goal make auth safer')).toBe(false);
    // omp 19.9.2 gave `/tan` a text-mode RPC handler; it forwards now.
    expect(isTuiOnlySlashCommand('/tan audit the queue')).toBe(false);
    // `/plan-review` is rewritten to Kabmo's own extension review action.
    expect(isTuiOnlySlashCommand('/plan-review')).toBe(false);
  });
});
