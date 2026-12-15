/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Loudness normalization for every notification sound, BEFORE the user volume
 * control.
 *
 * A peak-normalized sound is not equal-loudness: a short bright click with the
 * same peak as a sustained chord sounds quieter, and an arbitrary upload can be
 * full scale while another sits near silence. Every source therefore lands on
 * the same active RMS, and a peak ceiling keeps a spiky clip from boosting into
 * clipping. One linear gain per sound preserves its envelope, balance and
 * identity.
 *
 * Active RMS ignores the silent tail around a cue by measuring only samples at
 * least 2% of the clip's own peak. That keeps a long silence in an upload from
 * dragging its RMS down and over-boosting the audible part.
 */

import type { NotificationSoundPreset } from '@/shared/lib/notifications/sound-catalog';
import { renderPresetSamples } from '@/shared/lib/notifications/sound-preset-render';

export const NOTIFICATION_SOUND_TARGET_ACTIVE_RMS = 0.18;
export const NOTIFICATION_SOUND_PEAK_CEILING = 0.9;
export const NOTIFICATION_SOUND_ACTIVE_FLOOR_RATIO = 0.02;

/** Shared gain calculation from a clip's peak and active RMS. */
export function normalizationGainFromPeakAndRms(peak: number, activeRms: number): number {
  if (!(peak > 0) || !(activeRms > 0)) return 1;
  return Math.min(
    NOTIFICATION_SOUND_TARGET_ACTIVE_RMS / activeRms,
    NOTIFICATION_SOUND_PEAK_CEILING / peak,
  );
}

/** One linear gain for a mono sample buffer, computed from its peak and active RMS. */
export function normalizationGainForSamples(samples: ArrayLike<number>): number {
  let peak = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const magnitude = Math.abs(samples[index] ?? 0);
    if (magnitude > peak) peak = magnitude;
  }
  if (peak <= 0) return 1;

  const floor = peak * NOTIFICATION_SOUND_ACTIVE_FLOOR_RATIO;
  let sum = 0;
  let active = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index] ?? 0;
    if (Math.abs(sample) >= floor) {
      sum += sample * sample;
      active += 1;
    }
  }
  if (active === 0) return 1;
  return normalizationGainFromPeakAndRms(peak, Math.sqrt(sum / active));
}

/** One linear gain for decoded channels, mixed to mono for the active RMS measurement. */
export function normalizationGainForChannels(
  channels: readonly ArrayLike<number>[],
  frames: number,
): number {
  if (channels.length === 0 || !(frames > 0)) return 1;

  let peak = 0;
  for (const channel of channels) {
    for (let frame = 0; frame < frames; frame += 1) {
      const magnitude = Math.abs(channel[frame] ?? 0);
      if (magnitude > peak) peak = magnitude;
    }
  }
  if (peak <= 0) return 1;

  const floor = peak * NOTIFICATION_SOUND_ACTIVE_FLOOR_RATIO;
  let sum = 0;
  let active = 0;
  for (let frame = 0; frame < frames; frame += 1) {
    let mixed = 0;
    for (const channel of channels) mixed += channel[frame] ?? 0;
    mixed /= channels.length;
    if (Math.abs(mixed) >= floor) {
      sum += mixed * mixed;
      active += 1;
    }
  }
  if (active === 0) return 1;
  return normalizationGainFromPeakAndRms(peak, Math.sqrt(sum / active));
}

const presetGains = new Map<string, number>();

/** The gain that brings a built-in preset's raw Web Audio envelope to the target loudness. */
export function presetNormalizationGain(preset: NotificationSoundPreset): number {
  const cached = presetGains.get(preset.id);
  if (cached !== undefined) return cached;
  const gain = normalizationGainForSamples(renderPresetSamples(preset));
  presetGains.set(preset.id, gain);
  return gain;
}
