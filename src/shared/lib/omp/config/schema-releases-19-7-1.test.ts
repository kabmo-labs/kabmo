/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The settings rows omp 19.7.1 adds and re-describes. Same contract as the
 * sibling release files: a regenerated schema cannot silently offer a key the
 * binary rejects, hide one behind a condition the panel cannot evaluate, or
 * lose a panel row.
 */

import { describe, expect, test } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';

describe('OMP_SCHEMA release rows (19.7.1)', () => {
  test('19.7.1 adds a config-only agy sweep row and keeps the panel at 534 entries', () => {
    // Measured against `omp config list --json` on 19.7.1: 708 keys, 534 of
    // which reach the panel (unchanged from 19.7.0).
    // `providers.antigravity-cli.conversationSweep` carries no `ui` block, so
    // neither omp's panel nor this schema offers it.
    expect(OMP_SCHEMA.source).toContain('708 settings');
    expect(Object.keys(OMP_SCHEMA.entries)).toHaveLength(534);
    expect(OMP_SCHEMA.entries['providers.antigravity-cli.conversationSweep']).toBeUndefined();
  });

  test('19.7.1 moves two descriptions: cloud speech and /reload', () => {
    expect(OMP_SCHEMA.entries['speech.cloud']?.ui.description).toContain('xiaomi-tts');
    expect(OMP_SCHEMA.entries['context.applyToolChangesImmediately']?.ui.description).toContain('/reload');
    expect(OMP_SCHEMA.entries['context.applyToolChangesImmediately']?.ui.description).not.toContain('/refresh');
  });
});
