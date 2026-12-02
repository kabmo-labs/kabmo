/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which agents this build advertises, and their launch lines.
 *
 * Two decisions are pinned here because both are easy to undo by accident:
 *
 *  - **`gemini` is GONE, `antigravity` replaced it.** Google deprecated Gemini
 *    CLI in favour of Antigravity CLI, and the two are one product line's
 *    ancestor and successor — listing both would offer a dead agent beside its
 *    replacement and split the same Google account across two tabs.
 *  - **`command-code` launches `cmd acp`.** `cmd` is the bin npm installs (the
 *    package also ships `cmdc` for Windows and the long `command-code` /
 *    `commandcode` aliases), and the docs' own editor setup names
 *    `{"command":"cmd","args":["acp"]}`.
 *
 * Every harness must also resolve BRAND ART: a catalog entry whose glyph key has
 * no mark draws an empty box in the sidebar and the tab strip, which is the
 * failure `harness-glyph.test.ts` guards from the other side.
 */

import { describe, expect, test } from 'bun:test';
import { HARNESS_CATALOG, HARNESS_IDS, harnessDescriptor, harnessRaisesApprovals } from './catalog';
import { HARNESS_LAUNCH } from '@kabmo-labs/kabmo-harness/launch/launch-table';

describe('harness catalog after the Gemini retirement', () => {
  test('gemini is not a harness this build offers', () => {
    expect(HARNESS_IDS as readonly string[]).not.toContain('gemini');
    expect(harnessDescriptor('gemini')).toBeUndefined();
    // Indexed, not dotted: `gemini` is not a `HarnessId` any more, which is the
    // point of this case — a dotted read would not even compile.
    expect((HARNESS_LAUNCH as Record<string, unknown>).gemini).toBeUndefined();
  });

  test('antigravity replaced it, over its own ACP server', () => {
    const descriptor = harnessDescriptor('antigravity');
    expect(descriptor?.transport).toBe('acp');
    expect(descriptor?.glyph).toBe('antigravity');
    // The vendor's documented line, verbatim.
    expect(HARNESS_LAUNCH.antigravity?.command).toEqual(['agy', 'acp']);
    // Replacing one with the other means the slot count did not grow a Google
    // agent: exactly one Google adapter is listed.
    const google = HARNESS_IDS.filter((id) => /gemini|antigravity/.test(id));
    expect(google).toEqual(['antigravity']);
  });

  test('command-code is listed and launches `cmd acp`', () => {
    const descriptor = harnessDescriptor('command-code');
    expect(descriptor?.transport).toBe('acp');
    expect(descriptor?.glyph).toBe('commandcode');
    expect(HARNESS_LAUNCH['command-code']?.command).toEqual(['cmd', 'acp']);
  });

  test('zcode is listed and launches the ACP bridge, not a `zcode acp` verb', () => {
    // The vendor CLI has no ACP subcommand: the ACP surface is the bridge that
    // spawns `zcode app-server --stdio`. A launch line written as
    // `['zcode', 'acp']` would look symmetrical and fail at spawn.
    const descriptor = harnessDescriptor('zcode');
    expect(descriptor?.transport).toBe('acp');
    expect(descriptor?.glyph).toBe('zcode');
    const command = HARNESS_LAUNCH.zcode?.command ?? [];
    expect(command[0]).toBe('npx');
    expect(command).toContain('zcode-acp-server@0.82.3');
    expect(command).not.toEqual(['zcode', 'acp']);
  });

  test('jcode is listed and launches its own `acp` subcommand', () => {
    // jcode ships the ACP server itself (`src/cli/acp.rs`), backed by its
    // daemon; the vendor installer is the only install path.
    const descriptor = harnessDescriptor('jcode');
    expect(descriptor?.transport).toBe('acp');
    expect(descriptor?.glyph).toBe('jcode');
    expect(HARNESS_LAUNCH.jcode?.command).toEqual(['jcode', 'acp']);
    expect(HARNESS_LAUNCH.jcode?.install).toContain('https://jcode.sh/install');
  });

  test('grok is listed and launches its own ACP server, approvals left on', () => {
    // Grok Build ships `grok agent stdio` itself. `--always-approve` must NOT be
    // in the launch line: it would silence `session/request_permission`, making
    // the composer's access tiers inert.
    const descriptor = harnessDescriptor('grok');
    expect(descriptor?.transport).toBe('acp');
    expect(descriptor?.glyph).toBe('grok');
    expect(HARNESS_LAUNCH.grok?.command).toEqual(['grok', 'agent', 'stdio']);
    expect(HARNESS_LAUNCH.grok?.command).not.toContain('--always-approve');
    expect(HARNESS_LAUNCH.grok?.install).toContain('https://x.ai/cli/install.sh');
  });

  test('hermes is listed and launches its own `acp` subcommand', () => {
    // Hermes ships the ACP adapter in-tree (`acp_adapter/`), so the launch line
    // is the CLI's own verb. The `acp` extra is a separate sync step, which the
    // install hint has to name or the subcommand does not exist on a stock
    // install.
    const descriptor = harnessDescriptor('hermes');
    expect(descriptor?.transport).toBe('acp');
    expect(descriptor?.glyph).toBe('hermes');
    expect(HARNESS_LAUNCH.hermes?.command).toEqual(['hermes', 'acp']);
    expect(HARNESS_LAUNCH.hermes?.install).toContain('hermes-agent.nousresearch.com/install.sh');
    expect(HARNESS_LAUNCH.hermes?.install).toContain("pm.sync_venv(['acp']");
  });

  test('omo is listed and bridges `omo --mode rpc` through pi-acp', () => {
    // OmO Native ships no ACP server of its own (measured against 5.1.x: no
    // `acp` subcommand). It is a senpi (pi fork) engine, so the pi-acp adapter
    // drives it over `omo --mode rpc`; `PI_ACP_PI_COMMAND` is the adapter's own
    // override for the binary it spawns.
    const descriptor = harnessDescriptor('omo');
    expect(descriptor?.transport).toBe('acp');
    expect(descriptor?.glyph).toBe('omo');
    expect(HARNESS_LAUNCH.omo?.command).toEqual(['npx', '-y', 'pi-acp@0.0.34']);
    expect(HARNESS_LAUNCH.omo?.env).toEqual({ PI_ACP_PI_COMMAND: 'omo' });
    expect(HARNESS_LAUNCH.omo?.requires?.binary).toBe('omo');
    expect(HARNESS_LAUNCH.omo?.install).toContain('get.omo.dev/install.sh');
  });

  test('every catalog entry has a launch line or is the built-in transport', () => {
    // The built-in transport has no agent to launch by definition; everything
    // else without a line would probe to "no launch command is configured",
    // which is what a missing table row looks like at runtime.
    for (const id of HARNESS_IDS) {
      if (HARNESS_CATALOG[id].builtIn) {
        expect(HARNESS_LAUNCH[id]).toBeUndefined();
        continue;
      }
      expect(HARNESS_LAUNCH[id], `no launch line for ${id}`).toBeDefined();
    }
  });

  test('no launch line survives for a harness the catalog dropped', () => {
    for (const id of Object.keys(HARNESS_LAUNCH)) {
      expect(HARNESS_IDS as readonly string[]).toContain(id);
    }
  });
});

/**
 * Which harnesses can ASK before running a tool.
 *
 * The composer's Access Control answers `session/request_permission`, so the
 * three tiers mean nothing on an agent that never sends one. Measured
 * 2026-12-03 on this machine: `jcode` 0.99.1's `src/cli/acp.rs` has no
 * `permission` token at all, and `pi-acp` 0.0.34 requests permission only for
 * pi's own extension dialogs — its tool execution is never gated through ACP,
 * which covers both `pi` and `omo`. Every other ACP harness here raises the
 * request (claude, codex, opencode, antigravity, zcode, cursor, grok, kimi,
 * qwen, command-code, hermes, minimax, dsh), and omp's own two transports gate
 * tools themselves.
 */
describe('harness approval capability', () => {
  test('the three measured silences lose the control', () => {
    for (const id of ['jcode', 'pi', 'omo']) {
      expect(harnessRaisesApprovals(id), id).toBe(false);
    }
  });

  test('every other catalog harness can raise an approval', () => {
    for (const id of HARNESS_IDS) {
      if (id === 'jcode' || id === 'pi' || id === 'omo') continue;
      expect(harnessRaisesApprovals(id), id).toBe(true);
    }
  });

  test('an unmeasured id and no harness keep the control', () => {
    // A user-added adapter has not been measured here; assuming it gates is the
    // safe direction — an absent control cannot be recovered by the operator.
    expect(harnessRaisesApprovals('my-custom-agent')).toBe(true);
    expect(harnessRaisesApprovals(null)).toBe(true);
    expect(harnessRaisesApprovals(undefined)).toBe(true);
  });
});
