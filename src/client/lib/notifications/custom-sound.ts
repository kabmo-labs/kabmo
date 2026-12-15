/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Playback for an uploaded notification sound.
 *
 * Bytes are fetched once per sound id and kept for the page's lifetime, so a
 * selected upload never re-downloads on every notification. `decodeAudioData`
 * detaches its input in some browsers, which is why a fresh slice is handed to
 * each decode while the cached buffer stays untouched.
 */

import { notificationSoundFileUrl } from '@/shared/lib/notifications/sound-catalog';
import {
  DEFAULT_NOTIFICATION_SOUND_VOLUME,
  notificationSoundGain,
} from '@/shared/lib/notifications/sound-volume';
import { createNotificationAudioContext } from '@/client/lib/notifications/audio-context';
import {
  bytesToBase64,
  decodeToWavBytes,
  isWavBytes,
} from '@/client/lib/notifications/sound-file';

const bytesCache = new Map<string, Promise<ArrayBuffer>>();
const nativeCache = new Map<string, Promise<string | null>>();

function loadSoundBytes(id: string): Promise<ArrayBuffer> {
  const cached = bytesCache.get(id);
  if (cached) return cached;
  const request = fetch(notificationSoundFileUrl(id), { cache: 'force-cache' }).then((response) => {
    if (!response.ok) throw new Error(`The sound request answered ${response.status}.`);
    return response.arrayBuffer();
  });
  bytesCache.set(id, request);
  request.catch(() => {
    // A failed fetch must not poison the cache: retrying after a reconnect is valid.
    if (bytesCache.get(id) === request) bytesCache.delete(id);
  });
  return request;
}

 /** Test seam: drop every cached upload so a case can serve different bytes. */
 export function clearCustomSoundCache(): void {
   bytesCache.clear();
   nativeCache.clear();
 }

/**
 * Base64 WAV bytes for a native shell banner.
 *
 * New uploads are already WAV. Legacy uploads in another format are decoded and
 * re-encoded once here, so Android, Apple, Windows and Linux all receive a file
 * they can play. A fetch or decode failure returns null and the shell falls back
 * to the slot's default chime.
 */
async function buildNativeSoundData(id: string): Promise<string | null> {
  try {
    const bytes = new Uint8Array(await loadSoundBytes(id));
    if (isWavBytes(bytes)) return bytesToBase64(bytes);
    const converted = await decodeToWavBytes(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    return converted ? bytesToBase64(converted) : null;
  } catch {
    return null;
  }
}

export function customSoundNativeData(id: string): Promise<string | null> {
  const cached = nativeCache.get(id);
  if (cached) return cached;
  const request = buildNativeSoundData(id);
  nativeCache.set(id, request);
  void request.then((value) => {
    if (value === null && nativeCache.get(id) === request) nativeCache.delete(id);
  });
  return request;
}

export async function playCustomSound(
  id: string,
  volume = DEFAULT_NOTIFICATION_SOUND_VOLUME,
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const ctx = createNotificationAudioContext();
  if (!ctx) return false;
  const close = () => {
    try {
      ctx.close();
    } catch {
      // Safe to ignore: the context is already gone.
    }
  };

  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const bytes = await loadSoundBytes(id);
    const buffer = await ctx.decodeAudioData(bytes.slice(0));
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const master = ctx.createGain();
    master.gain.setValueAtTime(notificationSoundGain(volume), ctx.currentTime);
    master.connect(ctx.destination);
    source.connect(master);
    source.start(ctx.currentTime);
    setTimeout(close, Math.max(500, Math.ceil(buffer.duration * 1000) + 250));
    return true;
  } catch (err) {
    close();
    console.warn(`Unable to play uploaded notification sound "${id}":`, err);
    return false;
  }
}
