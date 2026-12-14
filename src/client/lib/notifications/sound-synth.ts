/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Web Audio synth behind every built-in notification sound.
 *
 * A preset is data (tones with absolute schedule points), so the catalogue owns
 * the sound and this module owns the scheduling. Each playback owns one
 * AudioContext and closes it when the envelope has finished.
 */

import type { NotificationSoundPreset } from '@/shared/lib/notifications/sound-catalog';

interface WebkitWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export function playSynthPreset(preset: NotificationSoundPreset): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const AudioCtx = window.AudioContext || (window as WebkitWindow).webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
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
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.silenceEnd);

      osc.connect(gain);
      gain.connect(ctx.destination);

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
