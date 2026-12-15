/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The settings rows omp 19.6.0 adds and replaces. Same contract as the sibling
 * release files: a regenerated schema cannot silently offer a key the binary
 * rejects, hide one behind a condition the panel cannot evaluate, or keep a
 * retired switch.
 */

import { describe, expect, test } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';

describe('OMP_SCHEMA release rows (19.6.0)', () => {
  test('19.6.0 replaces the two usage switches with one usage panel', () => {
    // Measured against `omp config list --json` on 19.6.0: 698 keys, 526 of
    // which reach the panel. `display.showTokenUsage` and `showTurnTime` are
    // GONE; an existing config is migrated to `display.usage.items` by omp
    // itself, so offering the old keys would write values it ignores.
    expect(OMP_SCHEMA.source).toContain('707 settings');
    expect(OMP_SCHEMA.entries['display.showTokenUsage']).toBeUndefined();
    expect(OMP_SCHEMA.entries['display.showTurnTime']).toBeUndefined();

    expect(OMP_SCHEMA.entries['display.usage.enabled']).toMatchObject({
      type: 'boolean',
      default: true,
      ui: { tab: 'appearance', group: 'Display', label: 'Usage Lines' },
    });
    const items = OMP_SCHEMA.entries['display.usage.items'];
    expect(items?.type).toBe('array');
    expect(items?.default).toEqual(['turn.time', 'turn.tokens', 'turn.cost']);
    expect(items?.ui.condition).toBe('usageLinesShown');
    // The chips editor reads `ui.options`; without it the row falls back to a
    // raw JSON text field and the twelve item ids are untypeable from memory.
    const itemOptions = items?.ui.options;
    const options = Array.isArray(itemOptions) ? itemOptions : [];
    expect(options.map((option) => option.value)).toEqual([
      'turn.time', 'turn.tokens', 'turn.cost',
      'request.stamp', 'request.delta', 'request.duration', 'request.input',
      'request.output', 'request.cache', 'request.ttft', 'request.rate', 'request.cost',
    ]);
  });

  test('19.6.0 gates step summaries on a drawn request row', () => {
    // Upstream: `showsUsage(usageItems(s), "request")`. The old
    // `tokenUsageShown` condition no longer exists in the generated schema.
    expect(OMP_SCHEMA.entries['display.stepSummaries']?.ui.condition).toBe('requestUsageShown');
  });

  test('19.6.0 adds persistent thinking beside the effort ladder', () => {
    const thinking = OMP_SCHEMA.entries.defaultThinkingLevel;
    expect(thinking?.values).toContain('persistent');
    const thinkingOptions = thinking?.ui.options;
    const options = Array.isArray(thinkingOptions) ? thinkingOptions : [];
    const persistent = options.find((option) => option.value === 'persistent');
    expect(persistent).toMatchObject({ label: 'persistent' });
    expect(persistent?.description).toContain('long-running');
    // A per-spawn ceiling still tops out at `max`: persistent is an opt-in
    // mode, not an effort a range may grant.
    expect(OMP_SCHEMA.entries['task.maxEffort']?.ui.description).toContain('excludes persistent');
  });

  test('19.6.0 names precise mode in the extension mode control', () => {
    expect(OMP_SCHEMA.entries['extensionHandlers.modeControl']?.ui.description).toContain('precise');
  });
});
