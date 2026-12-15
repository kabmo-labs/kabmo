#!/usr/bin/env bun
/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Regenerate every native notification chime from the shared preset catalog.
 *
 * The browser synthesizes these envelopes with Web Audio from
 * `src/shared/lib/notifications/sound-catalog.ts`. A system notification cannot
 * run Web Audio: Android plays a channel's sound resource, iOS/macOS an
 * `UNNotificationSound`, Linux a `sound-file` and Windows `PlaySound`. Those
 * need files, so every preset is rendered once and committed here.
 *
 * Importing the catalogue (rather than copying its numbers) keeps the console
 * and every native shell on the same ten sounds. Output: 44.1 kHz, 16-bit mono
 * PCM. WAV because every consumer reads it with no transcoder, and Android's
 * resource names only allow `[a-z0-9_]`.
 */

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NOTIFICATION_SOUND_PRESETS,
  notificationSoundAssetFile,
} from '../../src/shared/lib/notifications/sound-catalog.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const SAMPLE_RATE = 44_100;

/** The oscillator frequency at `t` seconds, or 0 outside the tone's window. */
function frequencyAt(t, tone) {
  if (t < tone.start || t > tone.stop) return 0;
  if (tone.frequencyTo === undefined || tone.frequencyRampEnd === undefined) {
    return tone.frequency;
  }
  const local = t - tone.start;
  const rampEnd = Math.max(tone.frequencyRampEnd - tone.start, 1e-9);
  const ramp = Math.min(local / rampEnd, 1);
  return tone.frequency * Math.pow(tone.frequencyTo / tone.frequency, ramp);
}

/** The gain at `t`, reproducing `linearRamp` then `exponentialRamp`. */
function gainAt(t, tone) {
  if (t < tone.start || t > tone.silenceEnd) return 0;
  const local = t - tone.start;
  const attackEnd = Math.max(tone.attackEnd - tone.start, 1e-9);
  if (local <= attackEnd) return (tone.peak * local) / attackEnd;
  const decay = (local - attackEnd) / (tone.silenceEnd - tone.start - attackEnd);
  return tone.peak * Math.pow(0.0001 / tone.peak, decay);
}

/** Web Audio's four oscillators, all normalised to [-1, 1]. */
function waveValue(wave, phase) {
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

function render(preset) {
  const lastStop = Math.max(...preset.tones.map((tone) => tone.stop));
  const duration = lastStop + 0.08;
  const frames = Math.ceil(duration * SAMPLE_RATE);
  const samples = new Float64Array(frames);
  const phases = preset.tones.map(() => 0);

  for (let index = 0; index < frames; index += 1) {
    const t = index / SAMPLE_RATE;
    let mixed = 0;
    preset.tones.forEach((tone, at) => {
      const frequency = frequencyAt(t, tone);
      if (frequency === 0) return;
      phases[at] += (2 * Math.PI * frequency) / SAMPLE_RATE;
      mixed += waveValue(tone.wave, phases[at]) * gainAt(t, tone);
    });
    samples[index] = mixed;
  }
  return samples;
}

/**
 * Scaling.
 *
 * The raw envelopes peak between -17 and -14 dBFS — right for a Web Audio cue
 * mixed against nothing, inaudible as a system banner sitting under the OS's own
 * notification volume. Each file is scaled once to a peak of 0.75 (-2.5 dBFS).
 * One linear factor per file: the balance between the tones, and therefore the
 * sound's identity, is untouched.
 */
function encode(samples) {
  const peak = samples.reduce((highest, value) => Math.max(highest, Math.abs(value)), 0);
  const scale = peak > 0 ? 0.75 / peak : 1;
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((value, index) => {
    const clamped = Math.max(-1, Math.min(1, value * scale));
    data.writeInt16LE(Math.round(clamped * 32767), index * 2);
  });

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

for (const preset of NOTIFICATION_SOUND_PRESETS) {
  const file = notificationSoundAssetFile(preset.id);
  if (!file) throw new Error(`No native asset name for preset ${preset.id}`);
  const samples = render(preset);
  writeFileSync(join(HERE, file), encode(samples));
  console.log(`wrote ${file} (${(samples.length / SAMPLE_RATE * 1000).toFixed(0)} ms, ${SAMPLE_RATE} Hz mono)`);
}
