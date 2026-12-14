/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_NOTIFICATION_SOUND_VOLUME,
  clampNotificationSoundVolume,
  notificationSoundGain,
} from '@/shared/lib/notifications/sound-volume';

describe('notification sound volume', () => {
  test('absent or unreadable values fall back to the shipped 100%', () => {
    expect(clampNotificationSoundVolume(undefined)).toBe(DEFAULT_NOTIFICATION_SOUND_VOLUME);
    expect(clampNotificationSoundVolume(null)).toBe(100);
    expect(clampNotificationSoundVolume('')).toBe(100);
    expect(clampNotificationSoundVolume('loud')).toBe(100);
    expect(clampNotificationSoundVolume(Number.NaN)).toBe(100);
    expect(clampNotificationSoundVolume(Number.POSITIVE_INFINITY)).toBe(100);
  });

  test('out-of-range values clamp to 0–100 and round to a whole percent', () => {
    expect(clampNotificationSoundVolume(-5)).toBe(0);
    expect(clampNotificationSoundVolume(140)).toBe(100);
    expect(clampNotificationSoundVolume(42.6)).toBe(43);
    expect(clampNotificationSoundVolume('35')).toBe(35);
  });

  test('the Web Audio gain is the clamped percent over 100', () => {
    expect(notificationSoundGain(50)).toBe(0.5);
    expect(notificationSoundGain(0)).toBe(0);
    expect(notificationSoundGain(undefined)).toBe(1);
  });
});
