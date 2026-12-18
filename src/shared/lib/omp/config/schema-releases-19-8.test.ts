/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The settings rows omp 19.8.0 adds and the choices it starts offering. Same
 * contract as the sibling release files: a regenerated schema cannot silently
 * offer a key the binary rejects, hide one behind a condition the panel cannot
 * evaluate, or lose a panel row.
 */

import { describe, expect, test } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';

describe('OMP_SCHEMA release rows (19.8.0)', () => {
  test('19.8.0 adds the omp pass tunnel and Spotlight model rows', () => {
    // Measured against `omp config list --json` on 19.8.0: 709 keys, 536 of
    // which reach the panel (19.7.1 had 534). Neither row carries a
    // `ui.condition`, and the ten tabs are unchanged.
    expect(OMP_SCHEMA.source).toContain('709 settings');
    expect(Object.keys(OMP_SCHEMA.entries)).toHaveLength(536);
    expect(OMP_SCHEMA.entries['providers.stencilDeltaTunnel']).toMatchObject({
      type: 'boolean',
      default: true,
      ui: {
        tab: 'providers',
        group: 'Protocol',
        label: 'Stencil Delta Tunnel',
      },
    });
    const model = OMP_SCHEMA.entries['spotlight.model'];
    expect(model).toMatchObject({
      type: 'string',
      default: 'whiskers-latest',
      ui: {
        tab: 'tools',
        group: 'Developer',
        label: 'Spotlight Model',
      },
    });
    const options = model?.ui.options;
    expect(Array.isArray(options) ? options.map((option) => option.value) : []).toEqual([
      'whiskers-latest',
      'whiskers-1.0.0',
    ]);
  });

  test('19.8.0 lists Yolo-Auto as a paused provider whose shutdown date has passed', () => {
    // omp 19.7.1 scheduled Yolo-Auto's pause for 2026-12-18T00:00:00Z; the
    // schema generator reads the pause reason as of generation time, so the
    // option's description is the warning the user accepts when unpausing.
    const options = OMP_SCHEMA.entries['auth.unpausedProviders']?.ui.options;
    expect(Array.isArray(options) ? options : []).toContainEqual({
      value: 'yolo-auto',
      label: 'Yolo-Auto',
      description: 'Yolo-Auto shut down on 2026-12-18.',
    });
  });
});
