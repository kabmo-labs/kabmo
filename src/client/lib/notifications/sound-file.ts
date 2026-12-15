/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Uploaded notification sounds become normalized mono 16-bit PCM WAV before
 * they reach the server.
 *
 * The console already decodes whatever the browser can play with Web Audio; the
 * native shells cannot all decode MP3/OGG/WebM/FLAC, and Windows `PlaySound`
 * only reads WAV. Normalizing once at upload keeps the stored library playable
 * everywhere, and loudness normalization gives every upload the same source
 * level before the user's volume control. The server still sniffs magic bytes
 * and accepts legacy formats.
 */

import { MAX_CUSTOM_SOUND_BYTES } from '@/shared/lib/notifications/sound-catalog';
import { normalizationGainForChannels } from '@/shared/lib/notifications/sound-loudness';
import { createNotificationAudioContext } from '@/client/lib/notifications/audio-context';

const TOO_LONG = `That sound is too long to fit in ${MAX_CUSTOM_SOUND_BYTES / (1024 * 1024)} MB. Use a shorter clip.`;
const UNDECODABLE = 'That audio file could not be decoded. Try WAV, MP3, OGG or M4A.';

/** True for the WAV magic header the native shells accept. */
export function isWavBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  const ascii = (start: number, length: number) =>
    String.fromCharCode(...bytes.subarray(start, start + length));
  return ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE';
}

type DecodedAudio = Pick<AudioBuffer, 'numberOfChannels' | 'length' | 'sampleRate' | 'getChannelData'>;

export function encodeMonoWav(
  buffer: DecodedAudio,
  normalize = true,
): Uint8Array {
  const frames = buffer.length;
  const sampleRate = buffer.sampleRate;
  const bytes = new Uint8Array(44 + frames * 2);
  const view = new DataView(bytes.buffer);
  const writeAscii = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + frames * 2, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, frames * 2, true);

  const channelCount = Math.max(1, buffer.numberOfChannels);
  const channels = Array.from({ length: channelCount }, (_, channel) => buffer.getChannelData(channel));
  const gain = normalize ? normalizationGainForChannels(channels, frames) : 1;
  for (let frame = 0; frame < frames; frame += 1) {
    let mixed = 0;
    for (const channel of channels) mixed += channel[frame] ?? 0;
    const sample = Math.max(-1, Math.min(1, (mixed / channelCount) * gain));
    view.setInt16(44 + frame * 2, Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff), true);
  }
  return bytes;
}

/** Standard base64 for a binary payload, chunked so a 2 MB sound cannot blow the stack. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
}

export async function decodeToWavBytes(bytes: ArrayBuffer): Promise<Uint8Array | null> {
  const ctx = createNotificationAudioContext();
  if (!ctx) return null;
  try {
    const buffer = await ctx.decodeAudioData(bytes.slice(0));
    return encodeMonoWav(buffer);
  } catch {
    return null;
  } finally {
    try {
      await ctx.close();
    } catch {
      // Context already closed.
    }
  }
}

/**
 * Decode an upload and return a WAV file, or the original when no AudioContext
 * exists (tests, an old browser) so the server still validates the input.
 */
export async function normalizeUploadedSound(file: File): Promise<File> {
  const ctx = createNotificationAudioContext();
  if (!ctx) return file;

  try {
    if (ctx.state === 'suspended') void ctx.resume();
    let buffer: AudioBuffer;
    try {
      buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    } catch {
      throw new Error(UNDECODABLE);
    }
    const maxFrames = Math.floor((MAX_CUSTOM_SOUND_BYTES - 44) / 2);
    if (buffer.length > maxFrames) throw new Error(TOO_LONG);
    const wav = encodeMonoWav(buffer);
    if (wav.byteLength > MAX_CUSTOM_SOUND_BYTES) throw new Error(TOO_LONG);
    const stem = file.name.replace(/\.[A-Za-z0-9]{1,8}$/, '').trim() || 'sound';
    return new File([wav], `${stem}.wav`, { type: 'audio/wav' });
  } finally {
    try {
      await ctx.close();
    } catch {
      // Context already closed.
    }
  }
}
