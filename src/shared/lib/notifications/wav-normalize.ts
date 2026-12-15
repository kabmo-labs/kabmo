/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Loudness-normalize an uploaded 16-bit PCM WAV without decoding it in a shell.
 *
 * New uploads are normalized by the browser, but an existing saved WAV from an
 * earlier build is already in SQLite. Serving it normalized gives every shell
 * the same loudness source without a destructive migration, and an already
 * normalized clip is returned untouched. Other formats and malformed WAVs are
 * left to the caller.
 */

import {
  NOTIFICATION_SOUND_ACTIVE_FLOOR_RATIO,
  normalizationGainFromPeakAndRms,
} from '@/shared/lib/notifications/sound-loudness';

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  let text = '';
  for (let index = 0; index < length; index += 1) {
    text += String.fromCharCode(bytes[offset + index] ?? 0);
  }
  return text;
}

interface Pcm16Layout {
  channels: number;
  dataOffset: number;
  dataSize: number;
}

function findPcm16Layout(bytes: Uint8Array, view: DataView): Pcm16Layout | null {
  if (bytes.byteLength < 12 || ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 4) !== 'WAVE') {
    return null;
  }
  let format: number | null = null;
  let channels = 0;
  let bits = 0;
  let dataOffset = -1;
  let dataSize = 0;
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const id = ascii(bytes, offset, 4);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (body + size > bytes.byteLength) return null;
    if (id === 'fmt ' && size >= 16) {
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true);
      bits = view.getUint16(body + 14, true);
    } else if (id === 'data') {
      dataOffset = body;
      dataSize = size;
    }
    offset = body + size + (size % 2);
  }
  if (format !== 1 || bits !== 16 || channels < 1 || dataOffset < 0 || dataSize < 2) return null;
  if (dataSize % (2 * channels) !== 0) return null;
  return { channels, dataOffset, dataSize };
}

/**
 * Return normalized PCM16 WAV bytes, the original bytes when already on target
 * or silent, or null when the input is not a valid PCM16 WAV.
 */
export function normalizePcm16Wav(bytes: Uint8Array): Uint8Array | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const layout = findPcm16Layout(bytes, view);
  if (!layout) return null;
  const { channels, dataOffset, dataSize } = layout;
  const frames = dataSize / (2 * channels);

  let peak = 0;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = view.getInt16(dataOffset + (frame * channels + channel) * 2, true) / 32768;
      const magnitude = Math.abs(sample);
      if (magnitude > peak) peak = magnitude;
    }
  }
  if (peak <= 0) return bytes;

  const floor = peak * NOTIFICATION_SOUND_ACTIVE_FLOOR_RATIO;
  let sum = 0;
  let active = 0;
  for (let frame = 0; frame < frames; frame += 1) {
    let mixed = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      mixed += view.getInt16(dataOffset + (frame * channels + channel) * 2, true) / 32768;
    }
    mixed /= channels;
    if (Math.abs(mixed) >= floor) {
      sum += mixed * mixed;
      active += 1;
    }
  }
  if (active === 0) return bytes;

  const gain = normalizationGainFromPeakAndRms(peak, Math.sqrt(sum / active));
  if (!Number.isFinite(gain) || Math.abs(gain - 1) < 0.005) return bytes;

  const output = bytes.slice();
  const outputView = new DataView(output.buffer, output.byteOffset, output.byteLength);
  const samples = frames * channels;
  for (let index = 0; index < samples; index += 1) {
    const sample = view.getInt16(dataOffset + index * 2, true) / 32768;
    const scaled = Math.max(-1, Math.min(1, sample * gain));
    outputView.setInt16(
      dataOffset + index * 2,
      Math.round(scaled < 0 ? scaled * 0x8000 : scaled * 0x7fff),
      true,
    );
  }
  return output;
}
