/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Web Audio synth behind every built-in notification sound.
 *
 * A preset is data (tones with absolute schedule points), so the catalogue owns
 * the sound and this module owns the scheduling. Each playback owns one
 * AudioContext and closes it when the envelope has finished. A fixed normalizer
 * places every preset on the shared loudness target before a master gain
 * carries the user's console volume.
 */

import type { NotificationSoundPreset } from '@/shared/lib/notifications/sound-catalog';
import {
  DEFAULT_NOTIFICATION_SOUND_VOLUME,
  notificationSoundGain,
} from '@/shared/lib/notifications/sound-volume';
import { presetNormalizationGain } from '@/shared/lib/notifications/sound-loudness';
import { NOTIFICATION_SOUND_SILENCE_FLOOR } from '@/shared/lib/notifications/sound-preset-render';
import { createNotificationAudioContext } from '@/client/lib/notifications/audio-context';

export function playSynthPreset(
  preset: NotificationSoundPreset,
  volume = DEFAULT_NOTIFICATION_SOUND_VOLUME,
): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const ctx = createNotificationAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(notificationSoundGain(volume), now);
    master.connect(ctx.destination);

    // Normalize the preset's loudness before the user's volume control; the
    // same gain is baked into the generated native WAV assets.
    const normalizer = ctx.createGain();
    normalizer.gain.setValueAtTime(presetNormalizationGain(preset), now);
    normalizer.connect(master);

    for (const tone of preset.tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = tone.wave;
      osc.frequency.setValueAtTime(tone.frequency, now + tone.start);
      if (tone.frequencyTo !== undefined && tone.frequencyRampEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(tone.frequencyTo, now + tone.frequencyRampEnd);
      }

      gain.gain.setValueAtTime(0, now + tone.start);
      gain.gain.linearRampToValueAtTime(tone.peak, now + tone.attackEnd);
      gain.gain.exponentialRampToValueAtTime(NOTIFICATION_SOUND_SILENCE_FLOOR, now + tone.silenceEnd);

      osc.connect(gain);
      gain.connect(normalizer);

      osc.start(now + tone.start);
      osc.stop(now + tone.stop);
    }

    setTimeout(() => {
      try {
        ctx.close();
      } catch {
        // Safe to ignore: the context is already gone.
      }
    }, preset.cleanupMs);
    return true;
  } catch (err) {
    console.warn(`Unable to play notification sound "${preset.id}":`, err);
    return false;
  }
}
