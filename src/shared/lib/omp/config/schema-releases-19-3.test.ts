/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The rows omp 19.3.0 and later add to the settings schema.
 *
 * Split from `schema-releases.test.ts` when that file reached its line ceiling;
 * the contract is the same: every bump pins the rows it brought, and the rows
 * it removed, so a regenerated schema cannot silently lose the panel's only
 * editor for a setting or keep offering a key the binary rejects.
 */

import { describe, expect, test } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';
import type { SchemaEntry } from '@kabmo-labs/kabmo-omp/schema/schema-types';

describe('OMP_SCHEMA release rows (19.3.0+)', () => {
  test("19.3.0's activity enum, fullscreen rows and wait window are offered", () => {
    // Measured against `omp config list --json` (659 keys) and `omp config get`
    // on 19.3.0, with 499 panel entries. The panel is the only place an omp
    // setting is reachable, so a schema regenerated without a row removes it.
    const expected: Record<string, { type: SchemaEntry['type']; tab: string; group: string; default: unknown }> = {
      'display.toolActivity': { type: 'enum', tab: 'appearance', group: 'Display', default: 'detailed' },
      'tui.screen': { type: 'enum', tab: 'appearance', group: 'Display', default: 'inline' },
      'wait.idleTimeout': { type: 'string', tab: 'tools', group: 'Execution', default: 'ladder' },
      'gitlab.enabled': { type: 'boolean', tab: 'tools', group: 'Available Tools', default: false },
      'find.timeoutMs': { type: 'number', tab: 'tools', group: 'Find', default: 20000 },
      'compaction.handoffTimeoutSeconds': { type: 'number', tab: 'context', group: 'Compaction', default: 0 },
    };
    for (const [key, want] of Object.entries(expected)) {
      const entry = OMP_SCHEMA.entries[key];
      expect({ key, entry: entry && { type: entry.type, tab: entry.ui.tab, group: entry.ui.group, default: entry.default } }).toEqual({
        key,
        entry: want,
      });
    }
    expect(OMP_SCHEMA.entries['display.toolActivity']?.values).toEqual(['detailed', 'concise', 'hidden']);
    expect(OMP_SCHEMA.entries['tui.screen']?.values).toEqual(['inline', 'fullscreen']);

    // The boolean this release replaced, and five keys removed outright, are
    // gone from omp's registry: a stale row is a write the binary rejects.
    for (const key of [
      'display.hideToolActivity', 'commands.enableClaudeUser', 'commands.enableOpencodeUser',
      'providers.antigravityEndpoint', 'tools.speculativeExecution.enabled',
      'tools.speculativeExecution.maxInFlight',
    ]) {
      expect(`${key}: ${String(OMP_SCHEMA.entries[key])}`).toBe(`${key}: undefined`);
    }

    // Defaults and enum values that moved with the release: the panel shows
    // the schema's value, so a stale row would offer what omp no longer does.
    expect(OMP_SCHEMA.entries['async.printWake']?.default).toBe(true);
    expect(OMP_SCHEMA.entries['tools.commandNotices']?.default).toBe(false);
    expect(OMP_SCHEMA.entries['tui.titleSpinner']?.default).toBe('centered');
    expect(OMP_SCHEMA.entries['tui.titleSpinner']?.values).toContain('centered');
    expect(OMP_SCHEMA.entries['model.toolCallLoopGuard.exemptTools']?.default).toContain('vibe_wait');
    expect(OMP_SCHEMA.entries['providers.fetch']?.values).toEqual(['auto', 'local', 'parallel', 'firecrawl', 'jina']);
    expect(OMP_SCHEMA.entries['snapcompact.shape']?.values).toContain('cjk16-bw');
    expect(OMP_SCHEMA.entries['snapcompact.shape']?.values).not.toContain('silver16-bw');
  });
});
