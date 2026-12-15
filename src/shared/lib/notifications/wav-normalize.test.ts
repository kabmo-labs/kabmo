/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { normalizePcm16Wav } from '@/shared/lib/notifications/wav-normalize';
import {
  NOTIFICATION_SOUND_ACTIVE_FLOOR_RATIO,
  NOTIFICATION_SOUND_PEAK_CEILING,
  NOTIFICATION_SOUND_TARGET_ACTIVE_RMS,
} from '@/shared/lib/notifications/sound-loudness';

function wavFromSamples(samples: readonly number[], sampleRate = 8000): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const write = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) bytes[offset + index] = text.charCodeAt(index);
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => {
    view.setInt16(44 + index * 2, Math.round(sample * 32767), true);
  });
  return bytes;
}

function readSamples(bytes: Uint8Array): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const samples: number[] = [];
  for (let offset = 44; offset + 1 < bytes.byteLength; offset += 2) {
    samples.push(view.getInt16(offset, true) / 32768);
  }
  return samples;
}

function activeRms(samples: readonly number[]): number {
  const peak = samples.reduce((highest, sample) => Math.max(highest, Math.abs(sample)), 0);
  const floor = peak * NOTIFICATION_SOUND_ACTIVE_FLOOR_RATIO;
  const active = samples.filter((sample) => Math.abs(sample) >= floor);
  return Math.sqrt(active.reduce((sum, sample) => sum + sample * sample, 0) / active.length);
}

describe('PCM16 WAV loudness normalization', () => {
  test('quiet and loud WAVs normalize to the same active RMS', () => {
    const quiet = normalizePcm16Wav(wavFromSamples([0, 0.05, -0.05, 0]));
    const loud = normalizePcm16Wav(wavFromSamples([0, 0.8, -0.8, 0]));
    expect(quiet).not.toBeNull();
    expect(loud).not.toBeNull();
    expect(activeRms(readSamples(quiet!))).toBeCloseTo(NOTIFICATION_SOUND_TARGET_ACTIVE_RMS, 2);
    expect(activeRms(readSamples(loud!))).toBeCloseTo(NOTIFICATION_SOUND_TARGET_ACTIVE_RMS, 2);
    const peak = readSamples(quiet!).reduce((highest, sample) => Math.max(highest, Math.abs(sample)), 0);
    expect(peak).toBeLessThanOrEqual(NOTIFICATION_SOUND_PEAK_CEILING + 0.001);
  });

  test('already normalized bytes are returned untouched', () => {
    const first = normalizePcm16Wav(wavFromSamples([0, 0.05, -0.05, 0]));
    expect(first).not.toBeNull();
    expect(normalizePcm16Wav(first!)).toBe(first);
  });

  test('non-WAV, malformed and non-PCM16 inputs are not rewritten', () => {
    expect(normalizePcm16Wav(new Uint8Array([1, 2, 3]))).toBeNull();
    const truncated = wavFromSamples([0, 0.1]).slice(0, 30);
    expect(normalizePcm16Wav(truncated)).toBeNull();
  });
});
