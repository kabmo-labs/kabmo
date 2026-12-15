/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_DONE_SOUND_ID,
  DEFAULT_WAIT_SOUND_ID,
  NOTIFICATION_SOUND_PRESETS,
  notificationSoundAssetFile,
  notificationSoundPreset,
} from '@/shared/lib/notifications/sound-catalog';

describe('notification sound catalog', () => {
  test('ships ten distinct built-in presets, keeping the default ids', () => {
    expect(NOTIFICATION_SOUND_PRESETS).toHaveLength(10);
    expect(new Set(NOTIFICATION_SOUND_PRESETS.map((preset) => preset.id)).size).toBe(10);
    expect(notificationSoundPreset(DEFAULT_DONE_SOUND_ID)?.label).toBe('Classic chime');
    expect(notificationSoundPreset(DEFAULT_WAIT_SOUND_ID)?.label).toBe('Waiting cue');
  });

  test('every preset maps to its generated native WAV asset', () => {
    const assets = NOTIFICATION_SOUND_PRESETS.map((preset) => notificationSoundAssetFile(preset.id));
    expect(assets).toEqual([
      'kabmo_notification.wav',
      'kabmo_attention.wav',
      'kabmo_soft_bell.wav',
      'kabmo_bright_arpeggio.wav',
      'kabmo_deep_settle.wav',
      'kabmo_double_pulse.wav',
      'kabmo_glass_tap.wav',
      'kabmo_warm_call.wav',
      'kabmo_echo_ping.wav',
      'kabmo_closing_chord.wav',
    ]);
    expect(notificationSoundAssetFile('custom:abc')).toBeNull();
  });

  test('every preset schedules valid tones before its cleanup deadline', () => {
    for (const preset of NOTIFICATION_SOUND_PRESETS) {
      expect(preset.tones.length).toBeGreaterThan(0);
      for (const tone of preset.tones) {
        expect(tone.start).toBeGreaterThanOrEqual(0);
        expect(tone.stop).toBeGreaterThan(tone.start);
        expect(tone.attackEnd).toBeGreaterThan(tone.start);
        expect(tone.silenceEnd).toBeGreaterThan(tone.attackEnd);
        expect(preset.cleanupMs).toBeGreaterThan(tone.stop * 1000);
      }
    }
  });
});
