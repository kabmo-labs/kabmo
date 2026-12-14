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

interface WebkitWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

const bytesCache = new Map<string, Promise<ArrayBuffer>>();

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
}

export async function playCustomSound(
  id: string,
  volume = DEFAULT_NOTIFICATION_SOUND_VOLUME,
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const AudioCtx = window.AudioContext || (window as WebkitWindow).webkitAudioContext;
  if (!AudioCtx) return false;

  const ctx = new AudioCtx();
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
