/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The TUI-only guard. Two failure modes matter and both are silent:
 *
 * - a name omp DOES implement over RPC gets refused, so a working command stops
 *   working in the chamber. That is why the table is asserted against omp's own
 *   registry rather than trusted, and why the predicate is name-only.
 * - a name omp does NOT implement slips through, which is the bug this module
 *   exists for: the prompt reaches the model as literal text and it improvises a
 *   turn around the string.
 */

import { describe, expect, test } from 'bun:test';

import { isTuiOnlySlashCommand, slashCommandName, tuiOnlyCommandNotice } from './tui-only';

describe('slashCommandName', () => {
  test('reads the token omp would dispatch on', () => {
    expect(slashCommandName('/plan')).toBe('plan');
    expect(slashCommandName('/PLAN')).toBe('plan');
    // Arguments, colon form, and leading whitespace all resolve to the name.
    expect(slashCommandName('/move /tmp/x')).toBe('move');
    expect(slashCommandName('/force:write')).toBe('force');
    expect(slashCommandName('   /clear')).toBe('clear');
  });

  test('a slash that is not a command is not a name', () => {
    expect(slashCommandName('fix a/b')).toBeNull();
    expect(slashCommandName('see /tmp/foo')).toBeNull();
    expect(slashCommandName('prose\n/plan')).toBeNull();
    expect(slashCommandName('/')).toBeNull();
    expect(slashCommandName('')).toBeNull();
  });
});

describe('isTuiOnlySlashCommand', () => {
  test('refuses the commands omp only implements in its TUI', () => {
    for (const command of ['/clear', '/new', '/login', '/hotkeys', '/resume', '/quit', '/exit']) {
      expect(isTuiOnlySlashCommand(command)).toBe(true);
    }
    // `local` is `handleTui`-only in omp's registry; unguarded, a typed
    // `/local` was sent to the model as prose.
    expect(isTuiOnlySlashCommand('/local')).toBe(true);
    expect(isTuiOnlySlashCommand('/local main.log')).toBe(true);
    // `schedule` joined the registry in 19.4.0, also `handleTui`-only; the
    // same failure would hit it without a row.
    expect(isTuiOnlySlashCommand('/schedule')).toBe(true);
    expect(isTuiOnlySlashCommand('/schedule list')).toBe(true);
    // `secrets` joined in 19.4.2, `handleTui`-only: it opens a hidden value
    // prompt, so a forward would hand the model the literal command.
    expect(isTuiOnlySlashCommand('/secrets')).toBe(true);
    expect(isTuiOnlySlashCommand('/secrets add token')).toBe(true);
    // `precise` joined in 19.6.0 as another `handleTui`-only session mode.
    expect(isTuiOnlySlashCommand('/precise')).toBe(true);
    expect(isTuiOnlySlashCommand('/precise on')).toBe(true);
    // Aliases count: omp resolves these to the same TUI-only entry.
    expect(isTuiOnlySlashCommand('/providers')).toBe(true);
    expect(isTuiOnlySlashCommand('/q')).toBe(true);
    expect(isTuiOnlySlashCommand('/status')).toBe(true);
    expect(isTuiOnlySlashCommand('/rewind')).toBe(true);
  });

  test('lets every command omp answers over RPC through', () => {
    // Sampled from the entries carrying a text-mode `handle`; a false
    // positive here silently breaks a working command.
    for (const command of [
      '/model',
      '/context',
      '/usage',
      '/compact',
      '/todo',
      '/mcp list',
      '/rename x',
      '/move /tmp',
      '/session info',
      '/skill:diagnose',
      '/review',
      // The rename of `/refresh` to `/reload` (alias retained) in 19.7.1 keeps
      // a text-mode handle on both names.
      '/reload',
      '/reload keep',
      '/refresh',
      // omp 19.8.7 moved `/guided-goal` and `/loop` to text mode.
      '/guided-goal make auth safer',
      '/loop 3 fix the build',
      // omp 19.9.2 gave `/tan` a text-mode RPC handler (`runTanCommand`) and
      // `/plan-review` an RPC handler Kabmo rewrites to its own review action.
      '/tan audit the queue',
      '/plan-review',
    ]) {
      expect(isTuiOnlySlashCommand(command)).toBe(false);
    }
  });

  test('does NOT refuse a command Kabmo answers itself', () => {
    // `/btw` is TUI-only in omp, but Kabmo owns it: the composer opens
    // the side-question panel. Refusing it here broke a working feature.
    expect(isTuiOnlySlashCommand('/btw')).toBe(false);
    expect(isTuiOnlySlashCommand('/btw how does this work')).toBe(false);
  });

  test('does NOT refuse /plan or /goal, which Kabmo now owns', () => {
    // Kabmo drives both through its own extension inside the child — `/plan`
    // gained a text-mode handle in 19.8.3 and `/goal` in 19.8.7, but Kabmo
    // rewrites both to its mode channel — so neither reaches the model as
    // literal text. `/plan-review` moved out of the guard in 19.9.2 and the
    // dispatcher rewrites it to the extension's review action.
    expect(isTuiOnlySlashCommand('/plan')).toBe(false);
    expect(isTuiOnlySlashCommand('/plan replace the queue')).toBe(false);
    expect(isTuiOnlySlashCommand('/goal')).toBe(false);
    expect(isTuiOnlySlashCommand('/goal Migrate the importer')).toBe(false);
    expect(isTuiOnlySlashCommand('/plan-review')).toBe(false);
  });

  test('does NOT refuse the UI commands Kabmo answers itself', () => {
    // `/tree`, `/copy` and `/open` are in omp's TUI-only set, but the
    // composer intercepts them before this predicate runs: they open a Kabmo
    // surface (tree overlay, copy picker, link opener).
    expect(isTuiOnlySlashCommand('/tree')).toBe(false);
    expect(isTuiOnlySlashCommand('/copy')).toBe(false);
    expect(isTuiOnlySlashCommand('/open')).toBe(false);
    expect(isTuiOnlySlashCommand('/hub')).toBe(false);
    expect(isTuiOnlySlashCommand('/subagents')).toBe(false);
  });

  test('ordinary prose is never a command', () => {
    expect(isTuiOnlySlashCommand('explain the plan')).toBe(false);
    expect(isTuiOnlySlashCommand('what does /clear do?')).toBe(false);
    expect(isTuiOnlySlashCommand('')).toBe(false);
  });
});

describe('tuiOnlyCommandNotice', () => {
  test('names the command and says where it works', () => {
    const notice = tuiOnlyCommandNotice('/plan do the thing');
    expect(notice).toContain('`/plan`');
    expect(notice).toContain('omp terminal only');
  });
});
