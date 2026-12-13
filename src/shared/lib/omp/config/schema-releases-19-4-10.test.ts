/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The rows omp 19.4.10 and later add to or retire from the settings schema.
 *
 * Split from `schema-releases-19-4.test.ts` when that file reached its line
 * ceiling; the contract is the same as the sibling release files: every bump
 * pins the rows it brought, the defaults it moved and the rows it retired, so a
 * regenerated schema cannot silently offer a value the binary rejects.
 */

import { describe, expect, test } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';
import type { SchemaEntry } from '@kabmo-labs/kabmo-omp/schema/schema-types';

describe('OMP_SCHEMA release rows (19.4.10+)', () => {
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

  test("19.4.11's step-summary row and extension allowlist", () => {
    // Measured against `omp config list --json` on 19.4.11: 696 keys, 525 of
    // which reach the panel. `enabledExtensions` is the other addition and
    // carries no `ui` block, so the panel never offers it. omp 19.6.0 moved
    // this row's condition to `requestUsageShown` (see schema-releases-19-6).
    const summaries = OMP_SCHEMA.entries['display.stepSummaries'];
    expect({
      type: summaries?.type,
      tab: summaries?.ui.tab,
      group: summaries?.ui.group,
      default: summaries?.default,
      condition: summaries?.ui.condition,
    }).toEqual({
      type: 'boolean',
      tab: 'appearance',
      group: 'Display',
      default: false,
      condition: 'requestUsageShown',
    });
    expect(OMP_SCHEMA.entries.enabledExtensions).toBeUndefined();
  });
});
