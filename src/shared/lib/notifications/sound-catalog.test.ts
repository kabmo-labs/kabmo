/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_DONE_SOUND_ID,
  DEFAULT_WAIT_SOUND_ID,
  NOTIFICATION_SOUND_PRESETS,
  notificationSoundPreset,
} from '@/shared/lib/notifications/sound-catalog';

describe('notification sound catalog', () => {
  test('ships ten distinct built-in presets, keeping the default ids', () => {
    expect(NOTIFICATION_SOUND_PRESETS).toHaveLength(10);
    expect(new Set(NOTIFICATION_SOUND_PRESETS.map((preset) => preset.id)).size).toBe(10);
    expect(notificationSoundPreset(DEFAULT_DONE_SOUND_ID)?.label).toBe('Classic chime');
    expect(notificationSoundPreset(DEFAULT_WAIT_SOUND_ID)?.label).toBe('Waiting cue');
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
