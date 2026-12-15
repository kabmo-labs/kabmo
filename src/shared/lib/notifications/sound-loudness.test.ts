/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { NOTIFICATION_SOUND_PRESETS } from '@/shared/lib/notifications/sound-catalog';
import {
  NOTIFICATION_SOUND_ACTIVE_FLOOR_RATIO,
  NOTIFICATION_SOUND_PEAK_CEILING,
  NOTIFICATION_SOUND_TARGET_ACTIVE_RMS,
  normalizationGainForChannels,
  normalizationGainForSamples,
  normalizationGainFromPeakAndRms,
  presetNormalizationGain,
} from '@/shared/lib/notifications/sound-loudness';
import { renderPresetSamples } from '@/shared/lib/notifications/sound-preset-render';

function activeRms(samples: ArrayLike<number>, gain = 1): number {
  let peak = 0;
  for (let index = 0; index < samples.length; index += 1) {
    peak = Math.max(peak, Math.abs(samples[index] ?? 0));
  }
  const floor = peak * NOTIFICATION_SOUND_ACTIVE_FLOOR_RATIO;
  let sum = 0;
  let count = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index] ?? 0;
    if (Math.abs(sample) >= floor) {
      sum += (sample * gain) ** 2;
      count += 1;
    }
  }
  return Math.sqrt(sum / Math.max(1, count));
}

describe('notification loudness normalization', () => {
  test('quiet and loud clips land on the same active RMS', () => {
    const quiet = [0, 0.05, -0.05, 0];
    const loud = [0, 0.5, -0.5, 0];
    const quietGain = normalizationGainForSamples(quiet);
    const loudGain = normalizationGainForSamples(loud);
    expect(activeRms(quiet, quietGain)).toBeCloseTo(NOTIFICATION_SOUND_TARGET_ACTIVE_RMS, 6);
    expect(activeRms(loud, loudGain)).toBeCloseTo(NOTIFICATION_SOUND_TARGET_ACTIVE_RMS, 6);
  });

  test('a peak ceiling prevents a low-RMS spike from clipping', () => {
    const spiky = [1, ...Array(99).fill(0.03)];
    const gain = normalizationGainForSamples(spiky);
    expect(gain).toBeCloseTo(NOTIFICATION_SOUND_PEAK_CEILING, 6);
    expect(gain).toBe(normalizationGainFromPeakAndRms(1, 0.137));
    expect(1 * gain).toBeLessThanOrEqual(NOTIFICATION_SOUND_PEAK_CEILING);
  });

  test('channels are mixed for RMS and silent clips are left alone', () => {
    const left = new Float32Array([0, 0.04, -0.04, 0]);
    const right = new Float32Array([0, 0.04, -0.04, 0]);
    expect(normalizationGainForChannels([left, right], 4)).toBeCloseTo(
      normalizationGainForSamples(left),
      6,
    );
    expect(normalizationGainForSamples([0, 0, 0])).toBe(1);
    expect(normalizationGainForChannels([], 0)).toBe(1);
  });

  test('every built-in preset normalizes to the target within the peak ceiling', () => {
    for (const preset of NOTIFICATION_SOUND_PRESETS) {
      const raw = renderPresetSamples(preset);
      const gain = presetNormalizationGain(preset);
      const peak = raw.reduce((highest, sample) => Math.max(highest, Math.abs(sample)), 0);
      expect(activeRms(raw, gain)).toBeCloseTo(NOTIFICATION_SOUND_TARGET_ACTIVE_RMS, 3);
      expect(peak * gain).toBeLessThanOrEqual(NOTIFICATION_SOUND_PEAK_CEILING + 1e-9);
    }
  });
});
