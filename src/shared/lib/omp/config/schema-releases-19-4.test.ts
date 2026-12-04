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
    expect(OMP_SCHEMA.source).toContain('669 settings');
  });
});
