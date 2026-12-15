/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The settings rows omp 19.7.0 adds, retires and re-defaults. Same contract as
 * the sibling release files: a regenerated schema cannot silently offer a key
 * the binary rejects, hide one behind a condition the panel cannot evaluate, or
 * keep a retired switch.
 */

import { describe, expect, test } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';

describe('OMP_SCHEMA release rows (19.7.0)', () => {
  test('19.7.0 retires appendOnlyContext and moves the source to 707 settings', () => {
    // Measured against `omp config list --json` on 19.7.0: 707 keys, 534 of
    // which reach the panel (19.6.1 had 525). `provider.appendOnlyContext` is
    // GONE — stable prompt and tool definitions are the default — and `omp
    // config set` refuses it with `Unknown setting`.
    expect(OMP_SCHEMA.source).toContain('707 settings');
    expect(Object.keys(OMP_SCHEMA.entries)).toHaveLength(534);
    expect(OMP_SCHEMA.entries['provider.appendOnlyContext']).toBeUndefined();
    expect(OMP_SCHEMA.entries['tools.intentTracing']).toBeDefined();
  });

  test('19.7.0 adds the live audio-control rows', () => {
    for (const key of ['live.inputDevice', 'live.outputDevice']) {
      expect(OMP_SCHEMA.entries[key]).toMatchObject({
        type: 'string',
        ui: { tab: 'providers', group: 'Services', options: 'runtime' },
      });
    }
    for (const key of ['live.echoCancellation', 'live.noiseSuppression', 'live.autoGain']) {
      expect(OMP_SCHEMA.entries[key]).toMatchObject({
        type: 'boolean',
        default: true,
        ui: { tab: 'providers', group: 'Services' },
      });
    }
    const voice = OMP_SCHEMA.entries['live.voice'];
    expect(voice?.default).toBe('');
    expect(voice?.ui.description).toContain("ChatGPT account");
    const options = Array.isArray(voice?.ui.options) ? voice.ui.options.map((option) => option.value) : [];
    expect(options).toContain('glimmer');
    expect(options).not.toContain('sol');
  });

  test('19.7.0 adds the composer bar, image eviction and tool-change rows', () => {
    const bar = OMP_SCHEMA.entries['composer.bar'];
    expect(bar).toMatchObject({
      type: 'array',
      default: ['mode', 'path', 'git', 'pr', 'collab', 'stream', 'cost'],
      ui: { tab: 'appearance', group: 'Composer', ordered: true },
    });
    // The chips editor reads `ui.options`; without it the bar falls back to a
    // raw JSON field and the 21 item ids are untypeable from memory.
    const barOptions = Array.isArray(bar?.ui.options) ? bar.ui.options.map((option) => option.value) : [];
    expect(barOptions).toHaveLength(21);
    expect(barOptions).toContain('cache_hit');
    expect(barOptions).toContain('session');

    const eviction = OMP_SCHEMA.entries['images.evictionStep'];
    expect(eviction).toMatchObject({
      type: 'number',
      default: 25,
      ui: { tab: 'appearance', group: 'Images' },
    });
    const steps = Array.isArray(eviction?.ui.options) ? eviction.ui.options.map((option) => option.value) : [];
    expect(steps).toEqual(['0', '10', '25', '50']);

    expect(OMP_SCHEMA.entries['context.applyToolChangesImmediately']).toMatchObject({
      type: 'boolean',
      default: false,
      ui: { tab: 'context', group: 'General' },
    });
    expect(OMP_SCHEMA.entries['computer.agentCursor']).toMatchObject({
      type: 'boolean',
      default: true,
      ui: { tab: 'tools', group: 'Computer' },
    });
    expect(OMP_SCHEMA.entries['providers.geminiStreamToolArguments']).toMatchObject({
      type: 'boolean',
      default: false,
      ui: { tab: 'providers', group: 'Protocol' },
    });
  });
});
