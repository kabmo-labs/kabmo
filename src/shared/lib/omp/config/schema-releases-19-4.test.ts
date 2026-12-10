/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The rows omp 19.4.0 and later add to the settings schema.
 *
 * Split from `schema-releases.test.ts` when that file reached its line ceiling;
 * the contract is the same as the sibling release files: every bump pins the
 * rows it brought and the defaults it moved, so a regenerated schema cannot
 * silently offer a value the binary rejects or lose a moved default.
 */

import { describe, expect, test } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';
import type { SchemaEntry } from '@kabmo-labs/kabmo-omp/schema/schema-types';

describe('OMP_SCHEMA release rows (19.4.0+)', () => {
  test("19.4.0's act toggle, provider icon and code frame rows are offered", () => {
    // Measured against `omp config list --json` (662 keys) and `omp config get`
    // on 19.4.0, with 502 panel entries. The panel is the only place an omp
    // setting is reachable, so a schema regenerated without a row removes it.
    const expected: Record<string, { type: SchemaEntry['type']; tab: string; group: string; default: unknown }> = {
      'act.enabled': { type: 'enum', tab: 'tools', group: 'Available Tools', default: 'auto' },
      'composer.providerIcon': { type: 'boolean', tab: 'appearance', group: 'Composer', default: false },
      'tui.codeFrame': { type: 'boolean', tab: 'appearance', group: 'Display', default: false },
    };
    for (const [key, want] of Object.entries(expected)) {
      const entry = OMP_SCHEMA.entries[key];
      expect({ key, entry: entry && { type: entry.type, tab: entry.ui.tab, group: entry.ui.group, default: entry.default } }).toEqual({
        key,
        entry: want,
      });
    }
    expect(OMP_SCHEMA.entries['act.enabled']?.values).toEqual(['auto', 'on', 'off']);

    // The subagent recursion default moved with the release: the panel shows
    // the schema's value, so a stale row would offer what omp no longer does.
    expect(OMP_SCHEMA.entries['task.maxRecursionDepth']?.default).toBe(1);
  });

  test("19.4.1's SSH multiplexing and tool-interceptor rows are offered", () => {
    const expected: Record<string, { type: SchemaEntry['type']; tab: string; group: string; default: unknown }> = {
      'ssh.multiplexing': { type: 'boolean', tab: 'tools', group: 'Execution', default: true },
      'toolInterceptor.enabled': { type: 'boolean', tab: 'interaction', group: 'Approvals', default: false },
    };
    for (const [key, want] of Object.entries(expected)) {
      const entry = OMP_SCHEMA.entries[key];
      expect({ key, entry: entry && { type: entry.type, tab: entry.ui.tab, group: entry.ui.group, default: entry.default } }).toEqual({
        key,
        entry: want,
      });
    }

    // The other two additions carry no `ui` block, so neither omp's panel nor
    // this schema offers them.
    expect(OMP_SCHEMA.entries['toolInterceptor.rules']).toBeUndefined();
    expect(OMP_SCHEMA.entries['hindsight.mentalModelMaxTokens']).toBeUndefined();
  });

  test("19.4.2's exit gate, prewalk timeout, web-access and image-size rows are offered", () => {
    // Measured against `omp config list --json` on 19.4.2: 669 keys, the same
    // 669 the panel enumerates (this release adds no config-only key). The
    // image row is a RENAME with an inverted default — `images.autoResize`
    // (true) is gone in favour of `images.noAutoResize` (false) — so an old
    // row would write a key the binary no longer reads.
    const expected: Record<string, { type: SchemaEntry['type']; tab: string; group: string; default: unknown }> = {
      'images.noAutoResize': { type: 'boolean', tab: 'appearance', group: 'Images', default: false },
      'input.confirmExit': { type: 'enum', tab: 'interaction', group: 'Input', default: 'off' },
      'prewalk.escalateTimeoutMs': { type: 'number', tab: 'model', group: 'Prewalk', default: 1000 },
      'providers.openaiExternalWebAccess': { type: 'boolean', tab: 'providers', group: 'Services', default: true },
    };
    for (const [key, want] of Object.entries(expected)) {
      const entry = OMP_SCHEMA.entries[key];
      expect({ key, entry: entry && { type: entry.type, tab: entry.ui.tab, group: entry.ui.group, default: entry.default } }).toEqual({
        key,
        entry: want,
      });
    }
    expect(OMP_SCHEMA.entries['input.confirmExit']?.values).toEqual(['off', 'double', 'confirm']);
    expect(OMP_SCHEMA.entries['images.autoResize']).toBeUndefined();

    // `secrets.enabled` moved from boolean/false to a three-value enum, and
    // `auto` is now the default; the panel renders the schema's `values`.
    const secrets = OMP_SCHEMA.entries['secrets.enabled'];
    expect({ type: secrets?.type, default: secrets?.default, values: secrets?.values }).toEqual({
      type: 'enum',
      default: 'auto',
      values: ['auto', 'on', 'off'],
    });
  });

  test("19.4.3's input-gate, LSP, approval and subagent rows are offered", () => {
    // Measured against `omp config list --json` on 19.4.3: 686 keys, of which
    // 518 reach the panel. The `lsp.*` trio is gated upstream on a scope that
    // Kabmo never edits (project settings), so `isConditionMet` treats those
    // guards as always true — pinned in `schema.test.ts`.
    const expected: Record<
      string,
      { type: SchemaEntry['type']; tab: string; group: string; default: unknown; condition?: string }
    > = {
      'tui.titlePrefix': { type: 'string', tab: 'appearance', group: 'Display', default: '' },
      'input.confirmClear': { type: 'enum', tab: 'interaction', group: 'Input', default: 'off' },
      'input.confirmInterrupt': { type: 'boolean', tab: 'interaction', group: 'Input', default: false },
      thinkingProgressUpdates: { type: 'boolean', tab: 'model', group: 'Thinking', default: false },
      'providers.anthropic.cacheKeepalive': { type: 'boolean', tab: 'model', group: 'Retry & Fallback', default: false },
      'live.sleepPrevention': { type: 'enum', tab: 'providers', group: 'Services', default: 'off' },
      'tools.approvalKeys': { type: 'enum', tab: 'interaction', group: 'Approvals', default: 'default' },
      'lsp.projectConfig': {
        type: 'boolean',
        tab: 'files',
        group: 'LSP',
        default: true,
        condition: 'lspProjectConfigNotProject',
      },
      'lsp.localBinaries': {
        type: 'boolean',
        tab: 'files',
        group: 'LSP',
        default: true,
        condition: 'lspLocalBinariesNotProject',
      },
      'lsp.workspaceDiagnostics': {
        type: 'boolean',
        tab: 'files',
        group: 'LSP',
        default: true,
        condition: 'lspWorkspaceDiagnosticsNotProject',
      },
      'task.peerMessaging': { type: 'boolean', tab: 'tasks', group: 'Subagents', default: true },
    };
    for (const [key, want] of Object.entries(expected)) {
      const entry = OMP_SCHEMA.entries[key];
      expect({
        key,
        entry: entry && {
          type: entry.type,
          tab: entry.ui.tab,
          group: entry.ui.group,
          default: entry.default,
          ...(want.condition ? { condition: entry.ui.condition } : {}),
        },
      }).toEqual({ key, entry: want });
    }
    expect(OMP_SCHEMA.entries['input.confirmClear']?.values).toEqual(['off', 'double', 'confirm']);
    expect(OMP_SCHEMA.entries['live.sleepPrevention']?.values).toEqual(['off', 'idle', 'display']);
    expect(OMP_SCHEMA.entries['tools.approvalKeys']?.values).toEqual(['default', 'strict']);

    // Config-only additions move the source total but carry no `ui` block.
    for (const key of [
      'launch.ownerNotifications',
      'eval.envPassthrough.names',
      'eval.envPassthrough.prefixes',
      'task.maxEffortByModel',
      'mcp.allowedServers',
      'mcp.acpServers',
    ]) {
      expect(OMP_SCHEMA.entries[key]).toBeUndefined();
    }
    expect(OMP_SCHEMA.source).toContain('694 settings');
  });

  test("19.4.5's usage-refresh row and tree graph value are offered", () => {
    // Measured against `omp config list --json` on 19.4.5: 688 keys, 519 of
    // which reach the panel. `autolearn.maxTurns` is the other addition and
    // carries no `ui` block, so the panel never offers it.
    const usage = OMP_SCHEMA.entries['usage.refreshInterval'];
    expect({
      type: usage?.type,
      tab: usage?.ui.tab,
      group: usage?.ui.group,
      default: usage?.default,
      values: usage?.values,
    }).toEqual({
      type: 'enum',
      tab: 'providers',
      group: 'Services',
      default: '5m',
      values: ['30s', '1m', '5m', 'off'],
    });
    expect(OMP_SCHEMA.entries['autolearn.maxTurns']).toBeUndefined();

    // `/tree` opens on its Branches graph once a session has branched, so the
    // schema's filter default moved and `branches` joined the vocabulary.
    expect(OMP_SCHEMA.entries.treeFilterMode?.default).toBe('branches');
    expect(OMP_SCHEMA.entries.treeFilterMode?.values).toContain('branches');
  });

  test("19.4.7's Exa search-mode row is offered", () => {
    // Measured against `omp config list --json` on 19.4.7: 689 keys, 520 of
    // which reach the panel. This is the release's only addition, and it is a
    // panel row — dropping it would leave Exa's lite/full choice unreachable.
    const entry = OMP_SCHEMA.entries['exa.searchMode'];
    expect({
      type: entry?.type,
      tab: entry?.ui.tab,
      group: entry?.ui.group,
      default: entry?.default,
      values: entry?.values,
    }).toEqual({
      type: 'enum',
      tab: 'providers',
      group: 'Services',
      default: 'lite',
      values: ['lite', 'full'],
    });
  });

  test("19.4.8's continue-shortcut row is offered", () => {
    // Measured against `omp config list --json` on 19.4.8: 690 keys, 521 of
    // which reach the panel. This is the release's only addition, and it is the
    // first panel ARRAY with a non-empty option list that is not `ordered`.
    const entry = OMP_SCHEMA.entries['input.continueShortcuts'];
    const options = entry?.ui.options;
    expect({
      type: entry?.type,
      tab: entry?.ui.tab,
      group: entry?.ui.group,
      ordered: entry?.ui.ordered,
      default: entry?.default,
      options: Array.isArray(options) ? options.map((option) => option.value) : options,
    }).toEqual({
      type: 'array',
      tab: 'interaction',
      group: 'Input',
      ordered: undefined,
      default: ['.', 'c'],
      options: ['.', 'c'],
    });
  });

  test("19.4.9 retires encourageEdits and offers the reasoning and pending-jobs rows", () => {
    // Measured against `omp config list --json` on 19.4.9: 692 keys, 522 of
    // which reach the panel. The release DELETES one row (`encourageEdits`,
    // retired because the system prompt now always forbids python edits) and
    // adds two panel rows plus one config-only record.
    const reasoning = OMP_SCHEMA.entries.relocateForeignReasoning;
    expect({
      type: reasoning?.type,
      tab: reasoning?.ui.tab,
      group: reasoning?.ui.group,
      default: reasoning?.default,
    }).toEqual({ type: 'boolean', tab: 'model', group: 'Thinking', default: false });

    const pendingJobs = OMP_SCHEMA.entries['task.pendingJobs'];
    expect({
      type: pendingJobs?.type,
      tab: pendingJobs?.ui.tab,
      group: pendingJobs?.ui.group,
      default: pendingJobs?.default,
      values: pendingJobs?.values,
    }).toEqual({
      type: 'enum',
      tab: 'tasks',
      group: 'Subagents',
      default: 'handoff',
      values: ['handoff', 'block'],
    });

    // Offering `encourageEdits` would guarantee an `Unknown setting:` refusal
    // on write, and `task.agentMcp` carries no `ui` block, so it has no panel
    // row for Kabmo to render.
    expect(OMP_SCHEMA.entries.encourageEdits).toBeUndefined();
    expect(OMP_SCHEMA.entries['task.agentMcp']).toBeUndefined();
  });

  test("19.4.10 retires the background flags and offers six panel rows", () => {
    // Measured against `omp config list --json` on 19.4.10: 694 keys, 524 of
    // which reach the panel. The release DELETES four panel rows and two
    // config-only threshold records with the Bash `async` rework, and adds six
    // panel rows plus two config-only records.
    const expected: Record<
      string,
      { type: SchemaEntry['type']; tab: string; group: string; default: unknown; ordered?: boolean }
    > = {
      'composer.predictionTimeoutMs': {
        type: 'number',
        tab: 'interaction',
        group: 'Input',
        default: 15000,
      },
      'compaction.idleMethodOrder': {
        type: 'array',
        tab: 'context',
        group: 'Compaction',
        default: ['spotlight', 'shake'],
        ordered: true,
      },
      'compaction.spotlightTargetTokens': {
        type: 'number',
        tab: 'context',
        group: 'Compaction',
        default: 64000,
      },
      'task.maxIdleAgents': { type: 'number', tab: 'tasks', group: 'Subagents', default: 16 },
      'browser.relayBrowser': { type: 'enum', tab: 'tools', group: 'Grep & Browser', default: 'auto' },
      'dev.perfSampling': { type: 'boolean', tab: 'tools', group: 'Developer', default: false },
    };
    for (const [key, want] of Object.entries(expected)) {
      const entry = OMP_SCHEMA.entries[key];
      expect({
        key,
        entry: entry && {
          type: entry.type,
          tab: entry.ui.tab,
          group: entry.ui.group,
          default: entry.default,
          ...(want.ordered ? { ordered: entry.ui.ordered } : {}),
        },
      }).toEqual({ key, entry: want });
    }
    expect(OMP_SCHEMA.entries['browser.relayBrowser']?.values).toEqual([
      'auto',
      'chrome',
      'chrome-beta',
      'chrome-dev',
      'chrome-canary',
      'chromium',
      'brave',
      'helium',
    ]);

    // The compaction vocabulary moved too: a stale option list would hide the
    // new methods from the panel's own order editor.
    const options = OMP_SCHEMA.entries['compaction.methodOrder']?.ui.options;
    const methods = Array.isArray(options) ? options.map((option) => option.value) : [];
    expect(methods).toContain('spotlight');
    expect(methods).toContain('smolscan');

    for (const key of [
      'async.enabled',
      'bash.autoBackground.enabled',
      'bash.reapBackground',
      'eval.autoBackground.enabled',
      'bash.autoBackground.thresholdMs',
      'eval.autoBackground.thresholdMs',
    ]) {
      expect(OMP_SCHEMA.entries[key]).toBeUndefined();
    }

    // Config-only additions move the source total but carry no `ui` block.
    expect(OMP_SCHEMA.entries['hindsight.conversationTags']).toBeUndefined();
    expect(OMP_SCHEMA.entries['task.agentCacheRetentionOverrides']).toBeUndefined();
  });
});
