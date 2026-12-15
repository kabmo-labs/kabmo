/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The one place a notification audio context is constructed.
 *
 * Safari exposes the constructor under `webkitAudioContext`; every playback and
 * upload path must find the same one or a selection silently goes silent on
 * that browser.
 */

interface WebkitWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

export function createNotificationAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as WebkitWindow).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    return new AudioCtx();
  } catch {
    return null;
  }
}
