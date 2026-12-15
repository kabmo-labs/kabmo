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
 * Both sides share `sound-preset-render.ts` and `sound-loudness.ts`, so every
 * file is loudness-normalized to the same active RMS before the user's volume
 * control. Output: 44.1 kHz, 16-bit mono PCM. WAV because every consumer reads
 * it with no transcoder, and Android's resource names only allow `[a-z0-9_]`.
 */

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NOTIFICATION_SOUND_PRESETS,
  notificationSoundAssetFile,
} from '../../src/shared/lib/notifications/sound-catalog.ts';
import { renderPresetSamples } from '../../src/shared/lib/notifications/sound-preset-render.ts';
import { normalizationGainForSamples } from '../../src/shared/lib/notifications/sound-loudness.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const SAMPLE_RATE = 44_100;

/**
 * Encode the rendered samples after applying the shared loudness gain.
 *
 * One linear factor per file: the balance between tones, and therefore the
 * sound's identity, is untouched. The gain itself comes from
 * `sound-loudness.ts`, the same module the browser uses, so generated WAVs and
 * console playback land on the same active RMS.
 */
function encode(samples) {
  const gain = normalizationGainForSamples(samples);
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((value, index) => {
    const clamped = Math.max(-1, Math.min(1, value * gain));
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
  const samples = renderPresetSamples(preset, SAMPLE_RATE);
  const gain = normalizationGainForSamples(samples);
  writeFileSync(join(HERE, file), encode(samples));
  console.log(
    `wrote ${file} (${((samples.length / SAMPLE_RATE) * 1000).toFixed(0)} ms, gain ${gain.toFixed(2)}, ${SAMPLE_RATE} Hz mono)`,
  );
}
