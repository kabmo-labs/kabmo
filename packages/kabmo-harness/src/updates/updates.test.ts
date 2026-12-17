/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Version state for every harness, and how each one updates.
 *
 * The failure this prevents is a FABRICATED comparison. The first version of the
 * table pointed `claude` at `@anthropic-ai/claude-code` while the probe reports
 * `@agentclientprotocol/claude-agent-acp`: measured on a real probe, that read
 * "0.100.0 → 2.1.318", an update across two unrelated number lines. Numbers that
 * look comparable but are not are worse than a dash.
 *
 * So the cases are about kinds of knowledge:
 *
 *  - `npm` — a registry read is a real answer, and the comparison needs BOTH
 *    numbers. One missing is `—`, never "up to date".
 *  - `self` — the CLI owns its updater; Kabmo must not install a package behind
 *    the vendor's launcher, so the fact is the COMMAND.
 *  - `own` — a vendor installer owns it, and the route refuses with the reason.
 */

import { describe, expect, test } from 'bun:test';
import {
  HARNESS_UPDATE_FACTS,
  harnessLatestSources,
  harnessUpdateFacts,
  latestBasis,
  latestSourceFor,
  latestSourceForVersion,
} from './updates';
import { HARNESS_IDS } from '@kabmo-labs/kabmo-harness/catalog';

describe('update facts per harness', () => {
  test('every harness this build lists has facts', () => {
    for (const id of HARNESS_IDS) {
      // `omp-rpc` is the built-in transport: no agent, nothing to update.
      if (id === 'omp-rpc') continue;
      expect(HARNESS_UPDATE_FACTS[id], `no update facts for ${id}`).toBeDefined();
    }
  });

  test('the npm package is the one the PROBE reports, not a neighbouring one', () => {
    // `claude` probed as @agentclientprotocol/claude-agent-acp 0.100.0. Pointing
    // the table at @anthropic-ai/claude-code compared 0.100 against 2.1.
    expect(latestSourceFor('claude')).toBe('@agentclientprotocol/claude-agent-acp');
    expect(latestSourceFor('codex')).toBe('@agentclientprotocol/codex-acp');
  });

  test('a retired harness has no update facts, so nothing is offered', () => {
    // `opencode2` is gone from the catalog: the 2.x preview became a shim for
    // `opencode`. A stale row naming it must find no facts rather than a package.
    expect(harnessUpdateFacts('opencode2')).toBeNull();
    expect(latestSourceFor('opencode2')).toBeNull();
  });

  test('a self-updating CLI has no INSTALL package but names its own latest source', () => {
    // `latestSourceFor` is the npm package Kabmo would install; a self-updating
    // CLI must never be installed by Kabmo, but its version can still be read.
    expect(latestSourceFor('opencode')).toBeNull();
    expect(latestBasis('opencode')).toBe('self');
    expect(harnessUpdateFacts('opencode')?.command).toBe('opencode upgrade');
    expect(harnessUpdateFacts('command-code')?.command).toBe('cmd update');
    expect(harnessLatestSources('command-code')).toEqual([{ kind: 'npm', pkg: 'command-code' }]);
  });

  test('opencode picks its latest channel from the installed major', () => {
    // 1.x is published on npm; 2.x ships from GitHub releases. Comparing across
    // the two lines would announce an upgrade `opencode upgrade` does not run.
    expect(latestSourceForVersion('opencode', '1.19.5')).toEqual({ kind: 'npm', pkg: 'opencode-ai', major: 1 });
    expect(latestSourceForVersion('opencode', '2.2.5')).toEqual({ kind: 'github', repo: 'anomalyco/opencode', major: 2 });
    expect(latestSourceForVersion('opencode', null)).toBeNull();
  });

  test('a vendor-managed harness reports its latest from the vendor release', () => {
    expect(harnessUpdateFacts('antigravity')?.latest).toEqual({
      kind: 'github',
      repo: 'google-antigravity/antigravity-cli',
    });
    expect(latestSourceForVersion('antigravity', '1.5.25')).toEqual({
      kind: 'github',
      repo: 'google-antigravity/antigravity-cli',
    });
  });

  test('a CLI published on npm carries its own package for the comparison', () => {
    expect(harnessUpdateFacts('codex')?.cli).toEqual({
      bin: 'codex',
      name: 'codex',
      pkg: '@openai/codex',
    });
    expect(harnessUpdateFacts('zcode')?.cli).toMatchObject({ pkg: 'zcode-app-cli' });
    expect(harnessUpdateFacts('pi')?.cli).toMatchObject({ pkg: '@earendil-works/pi-coding-agent' });
    expect(harnessUpdateFacts('codex')?.command).toBe('codex update');
  });

  test('a vendor-installed harness is marked as not Kabmo’s to replace', () => {
    expect(harnessUpdateFacts('antigravity')?.kind).toBe('own');
    expect(harnessUpdateFacts('cursor')?.kind).toBe('own');
    // It still carries the command, so the UI can show what WOULD update it.
    expect(harnessUpdateFacts('antigravity')?.command).toContain('antigravity.google');
  });

  test('omp-acp defers to the Oh-My-Pi entry', () => {
    // Same agent, same installer: two buttons for one binary is how a reader
    // updates the same thing twice and cannot tell which one took effect.
    expect(harnessUpdateFacts('omp-acp')?.kind).toBe('self');
    expect(harnessUpdateFacts('omp-acp')?.command).toBe('omp update');
  });

  test('dsh compares its CLI package, not the ACP surface version', () => {
    // Measured: the probe reports `deepseek-harness-acp` 0.0.1 while the
    // installed CLI is 0.2.2-rc.1. The agent part has no registry package of its
    // own; the CLI does, and that is the number an update can move.
    expect(latestSourceFor('dsh')).toBeNull();
    expect(harnessUpdateFacts('dsh')?.cli).toEqual({
      bin: 'dsh',
      name: 'deepseek-harness',
      pkg: '@deepseek-ai/dsh',
    });
  });

  test('an npx-launched adapter names the binary a global install writes', () => {
    // The launch line pins `npx -y pkg@version`; `npm i -g` writes this binary,
    // and the update route repoints the harness at it. Without the name the
    // install cannot take effect on the next spawn.
    expect(harnessUpdateFacts('claude')?.agentBin).toBe('claude-agent-acp');
    expect(harnessUpdateFacts('codex')?.agentBin).toBe('codex-acp');
    expect(harnessUpdateFacts('pi')?.agentBin).toBe('pi-acp');
    expect(harnessUpdateFacts('omo')?.agentBin).toBe('pi-acp');
    expect(harnessUpdateFacts('zcode')?.agentBin).toBe('zcode-acp-server');
  });

  test('omo reports the adapter and names the CLI it drives', () => {
    // The probe reports `pi-acp`; the binary underneath is OmO Native, which
    // updates through its own installer rather than an npm package.
    expect(latestSourceFor('omo')).toBe('pi-acp');
    expect(harnessUpdateFacts('omo')?.cli).toEqual({ bin: 'omo', name: 'OmO' });
  });

  test('an unknown harness has no facts at all', () => {
    expect(harnessUpdateFacts('some-future-agent')).toBeNull();
    expect(latestSourceFor('some-future-agent')).toBeNull();
    expect(latestBasis(null)).toBe('unknown');
  });
});
