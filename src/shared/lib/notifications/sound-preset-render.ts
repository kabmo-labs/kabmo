/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Render a preset's Web Audio envelope to raw PCM samples.
 *
 * Shared by the browser's normalization gain calculation and the committed WAV
 * asset generator, so the console and every native shell normalize the same
 * waveform to the same loudness. The scheduler stays in `sound-synth.ts`; this
 * module owns only the deterministic envelope math.
 */

import type {
  NotificationSoundPreset,
  NotificationSoundTone,
  NotificationSoundWave,
} from '@/shared/lib/notifications/sound-catalog';

/** Web Audio's exponential ramps cannot reach zero; this is the floor they meet. */
export const NOTIFICATION_SOUND_SILENCE_FLOOR = 0.0001;

function frequencyAt(t: number, tone: NotificationSoundTone): number {
  if (t < tone.start || t > tone.stop) return 0;
  if (tone.frequencyTo === undefined || tone.frequencyRampEnd === undefined) {
    return tone.frequency;
  }
  const local = t - tone.start;
  const rampEnd = Math.max(tone.frequencyRampEnd - tone.start, 1e-9);
  const ramp = Math.min(local / rampEnd, 1);
  return tone.frequency * Math.pow(tone.frequencyTo / tone.frequency, ramp);
}

function gainAt(t: number, tone: NotificationSoundTone): number {
  if (t < tone.start || t > tone.silenceEnd) return 0;
  const local = t - tone.start;
  const attackEnd = Math.max(tone.attackEnd - tone.start, 1e-9);
  if (local <= attackEnd) return (tone.peak * local) / attackEnd;
  const decay = (local - attackEnd) / (tone.silenceEnd - tone.start - attackEnd);
  return tone.peak * Math.pow(NOTIFICATION_SOUND_SILENCE_FLOOR / tone.peak, decay);
}

function waveValue(wave: NotificationSoundWave, phase: number): number {
  const wrapped = phase / (2 * Math.PI);
  const fraction = wrapped - Math.floor(wrapped);
  switch (wave) {
    case 'square':
      return fraction < 0.5 ? 1 : -1;
    case 'sawtooth':
      return 2 * fraction - 1;
    case 'triangle':
      return 4 * Math.abs(fraction - 0.5) - 1;
    default:
      return Math.sin(phase);
  }
}

export function renderPresetSamples(preset: NotificationSoundPreset, sampleRate = 44_100): Float64Array {
  const lastStop = Math.max(...preset.tones.map((tone) => tone.stop));
  const duration = lastStop + 0.08;
  const frames = Math.ceil(duration * sampleRate);
  const samples = new Float64Array(frames);
  const phases = preset.tones.map(() => 0);

  for (let index = 0; index < frames; index += 1) {
    const t = index / sampleRate;
    let mixed = 0;
    preset.tones.forEach((tone, at) => {
      const frequency = frequencyAt(t, tone);
      if (frequency === 0) return;
      phases[at] += (2 * Math.PI * frequency) / sampleRate;
      mixed += waveValue(tone.wave, phases[at]) * gainAt(t, tone);
    });
    samples[index] = mixed;
  }
  return samples;
}
