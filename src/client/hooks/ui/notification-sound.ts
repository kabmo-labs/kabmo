import { useCallback } from 'preact/hooks';
import { readKabmoSetting } from '@/shared/lib/settings/client';
import {
  DEFAULT_DONE_SOUND_ID,
  DEFAULT_WAIT_SOUND_ID,
  NOTIFICATION_SOUND_SETTING_KEYS,
  customSoundIdFromChoice,
  notificationSoundPreset,
  resolveNotificationSoundChoice,
  type NotificationSoundSlot,
} from '@/shared/lib/notifications/sound-catalog';
import { nativeBannerPlaysSound } from '@/client/lib/notifications/native-banner-sound';
import { playSynthPreset } from '@/client/lib/notifications/sound-synth';
import { playCustomSound } from '@/client/lib/notifications/custom-sound';

/** The shipped done cue, played by the menu's own test button and old callers. */
export function playNotificationSound() {
  const preset = notificationSoundPreset(DEFAULT_DONE_SOUND_ID);
  if (preset) playSynthPreset(preset);
}

/** The shipped wait-answer cue, kept as a public surface for existing callers. */
export function playInputRequiredSound() {
  const preset = notificationSoundPreset(DEFAULT_WAIT_SOUND_ID);
  if (preset) playSynthPreset(preset);
}

/** The stored choice for a slot, resolved to a valid preset or uploaded id. */
export function soundChoiceForSlot(
  slot: NotificationSoundSlot,
  appSettings?: Record<string, any>,
): string {
  const raw = readKabmoSetting<string>(NOTIFICATION_SOUND_SETTING_KEYS[slot], appSettings);
  return resolveNotificationSoundChoice(raw, slot);
}

/**
 * Play one choice: a synth preset starts synchronously, an upload resolves
 * after its cached bytes and decoding are ready. Returns false when playback
 * failed, so the settings page can say why a test stayed silent.
 */
export function playNotificationSoundChoice(
  choice: string,
  slot: NotificationSoundSlot,
): Promise<boolean> {
  const resolved = resolveNotificationSoundChoice(choice, slot);
  const preset = notificationSoundPreset(resolved);
  if (preset) return Promise.resolve(playSynthPreset(preset));
  const id = customSoundIdFromChoice(resolved);
  if (id) return playCustomSound(id);
  return Promise.resolve(false);
}

export function playSoundForSlot(
  slot: NotificationSoundSlot,
  appSettings?: Record<string, any>,
): Promise<boolean> {
  return playNotificationSoundChoice(soundChoiceForSlot(slot, appSettings), slot);
}

/**
 * Checks whether notification sound is enabled in user preferences.
 */
export function isChatSoundEnabled(appSettings?: Record<string, any>): boolean {
  if (typeof window === 'undefined') return true;

  const value = readKabmoSetting<boolean>(['chatCompletionSound', 'soundAlerts'], appSettings);
  return value === undefined ? true : Boolean(value);
}

/**
 * Triggers the completion notification sound if the user setting is enabled.
 *
 * Silent inside a shell: its banner plays the same chime, and playing both is
 * the double sound this design removes.
 */
export function triggerChatCompletionSound(appSettings?: Record<string, any>) {
  if (!isChatSoundEnabled(appSettings)) return;
  if (nativeBannerPlaysSound('finish', appSettings)) return;
  void playSoundForSlot('done', appSettings);
}

/**
 * Triggers the input-required cue, gated by the same notification preference as
 * the completion chime. Reads settings from the primed snapshot: the alert fires
 * from the app-wide session list, which has no settings props to thread.
 *
 * Silent inside a shell, like the completion chime — the shell's banner plays
 * the attention cue instead.
 */
export function triggerInputRequiredSound() {
  if (!isChatSoundEnabled()) return;
  if (nativeBannerPlaysSound('ask')) return;
  void playSoundForSlot('wait');
}

export function useNotificationSound() {
  const play = useCallback(() => {
    playNotificationSound();
  }, []);

  const triggerOnComplete = useCallback((appSettings?: Record<string, any>) => {
    triggerChatCompletionSound(appSettings);
  }, []);

  return {
    playNotificationSound: play,
    triggerChatCompletionSound: triggerOnComplete,
    isChatSoundEnabled,
  };
}
