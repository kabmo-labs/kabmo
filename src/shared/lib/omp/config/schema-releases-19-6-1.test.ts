/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The one panel row omp 19.6.1 retires. Same contract as the sibling release
 * files: a regenerated schema cannot keep offering a key the binary rejects.
 */

import { describe, expect, test } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';

describe('OMP_SCHEMA release rows (19.6.1)', () => {
  test('19.6.1 retires the out:// reply switch', () => {
    // Measured against `omp config list --json` on 19.6.1: 698 keys, 525 of
    // which reach the panel (19.6.0 had 526). `out.enabled` is GONE with the
    // `out://` mid-turn reply channel, and `omp config set` refuses it with
    // `Unknown setting`. The row beside it stays, so the removal is one key
    // rather than a moved group.
    expect(OMP_SCHEMA.source).toContain('707 settings');
    expect(OMP_SCHEMA.entries['out.enabled']).toBeUndefined();
    expect(OMP_SCHEMA.entries['tools.intentTracing']).toBeDefined();
  });
});
