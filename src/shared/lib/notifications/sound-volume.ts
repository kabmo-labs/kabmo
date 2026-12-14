/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Console notification-sound volume: the stored key, its shipped value, and
 * the clamp every reader applies.
 *
 * The stored blob is untrusted (a direct API write, a downgrade, a hand-edited
 * row), so the clamp lives here rather than in each caller. The stored value is
 * a 0–100 percent; Web Audio uses the 0–1 gain derived by
 * `notificationSoundGain`.
 */

export const NOTIFICATION_SOUND_VOLUME_SETTING_KEY = 'notificationSoundVolume';
export const DEFAULT_NOTIFICATION_SOUND_VOLUME = 100;
export const MIN_NOTIFICATION_SOUND_VOLUME = 0;
export const MAX_NOTIFICATION_SOUND_VOLUME = 100;

/** Normalise a stored value to a whole percent in 0–100; absent/invalid → 100. */
export function clampNotificationSoundVolume(value: unknown): number {
  const numeric =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(numeric)) return DEFAULT_NOTIFICATION_SOUND_VOLUME;
  return Math.min(
    MAX_NOTIFICATION_SOUND_VOLUME,
    Math.max(MIN_NOTIFICATION_SOUND_VOLUME, Math.round(numeric)),
  );
}

/** The Web Audio gain (0–1) for a stored percent. */
export function notificationSoundGain(volume: unknown): number {
  return clampNotificationSoundVolume(volume) / MAX_NOTIFICATION_SOUND_VOLUME;
}
