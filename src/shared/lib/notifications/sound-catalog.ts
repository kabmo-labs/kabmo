/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Built-in notification sounds, the two event slots that pick one, and the
 * choice prefix for uploaded sounds.
 *
 * The browser synthesizes these envelopes with Web Audio, while native shells
 * play the same envelopes from generated WAV assets. A preset is data so both
 * sides describe the same sound.
 *
 * Uploaded sounds are referenced as `custom:<id>`: the bytes live in
 * `notification_sounds` (SQLite) and are served by one route, so switching
 * sounds never re-uploads them.
 */

export type NotificationSoundSlot = 'done' | 'wait';

export type NotificationSoundWave = 'sine' | 'triangle' | 'square' | 'sawtooth';

export interface NotificationSoundTone {
  wave: NotificationSoundWave;
  /** Start and stop, in seconds relative to `ctx.currentTime`. */
  start: number;
  stop: number;
  frequency: number;
  /** Present only when the pitch ramps; a fixed tone schedules no ramp. */
  frequencyTo?: number;
  /** End of the pitch ramp, in seconds relative to `ctx.currentTime`. */
  frequencyRampEnd?: number;
  peak: number;
  /** End of the linear attack, in seconds relative to `ctx.currentTime`. */
  attackEnd: number;
  /** End of the exponential decay, in seconds relative to `ctx.currentTime`. */
  silenceEnd: number;
}

export interface NotificationSoundPreset {
  id: string;
  label: string;
  hint: string;
  /** How long the owned AudioContext stays open before it is closed. */
  cleanupMs: number;
  tones: readonly NotificationSoundTone[];
}

export const NOTIFICATION_SOUNDS_ROUTE = '/api/settings/notification-sounds';
export const CUSTOM_SOUND_PREFIX = 'custom:';
export const DEFAULT_DONE_SOUND_ID = 'classic';
export const DEFAULT_WAIT_SOUND_ID = 'attention';
export const MAX_CUSTOM_SOUND_BYTES = 2 * 1024 * 1024;
export const MAX_CUSTOM_SOUNDS = 50;
export const NOTIFICATION_SOUND_ACCEPT = [
  'audio/wav',
  'audio/mpeg',
  'audio/ogg',
  'audio/mp4',
  'audio/webm',
  'audio/flac',
  '.wav',
  '.mp3',
  '.ogg',
  '.m4a',
  '.webm',
  '.flac',
].join(',');

export const NOTIFICATION_SOUND_SETTING_KEYS: Readonly<Record<NotificationSoundSlot, string>> = {
  done: 'notificationSoundDone',
  wait: 'notificationSoundWait',
};

/** One saved upload as the route answers it; `url` serves the bytes. */
export interface NotificationSoundRecord {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: number;
  url: string;
}

export const NOTIFICATION_SOUND_PRESETS: readonly NotificationSoundPreset[] = [
  {
    id: DEFAULT_DONE_SOUND_ID,
    label: 'Classic chime',
    hint: 'Climbing two-tone chime',
    cleanupMs: 550,
    tones: [
      {
        wave: 'sine',
        start: 0,
        stop: 0.32,
        frequency: 587.33,
        frequencyTo: 880,
        frequencyRampEnd: 0.1,
        peak: 0.14,
        attackEnd: 0.02,
        silenceEnd: 0.32,
      },
      {
        wave: 'sine',
        start: 0.06,
        stop: 0.42,
        frequency: 880,
        frequencyTo: 1174.66,
        frequencyRampEnd: 0.18,
        peak: 0.1,
        attackEnd: 0.08,
        silenceEnd: 0.42,
      },
    ],
  },
  {
    id: DEFAULT_WAIT_SOUND_ID,
    label: 'Waiting cue',
    hint: 'Falling triangle step',
    cleanupMs: 800,
    tones: [
      {
        wave: 'triangle',
        start: 0,
        stop: 0.18,
        frequency: 880,
        peak: 0.11,
        attackEnd: 0.015,
        silenceEnd: 0.18,
      },
      {
        wave: 'triangle',
        start: 0.16,
        stop: 0.62,
        frequency: 659.25,
        peak: 0.13,
        attackEnd: 0.175,
        silenceEnd: 0.62,
      },
    ],
  },
  {
    id: 'soft-bell',
    label: 'Soft bell',
    hint: 'Warm bell with a soft octave',
    cleanupMs: 1100,
    tones: [
      {
        wave: 'sine',
        start: 0,
        stop: 0.85,
        frequency: 523.25,
        peak: 0.12,
        attackEnd: 0.015,
        silenceEnd: 0.85,
      },
      {
        wave: 'sine',
        start: 0.02,
        stop: 0.7,
        frequency: 1046.5,
        peak: 0.05,
        attackEnd: 0.03,
        silenceEnd: 0.7,
      },
    ],
  },
  {
    id: 'bright-arpeggio',
    label: 'Bright arpeggio',
    hint: 'Three rising notes',
    cleanupMs: 750,
    tones: [
      {
        wave: 'sine',
        start: 0,
        stop: 0.22,
        frequency: 659.25,
        peak: 0.1,
        attackEnd: 0.012,
        silenceEnd: 0.22,
      },
      {
        wave: 'sine',
        start: 0.09,
        stop: 0.32,
        frequency: 783.99,
        peak: 0.1,
        attackEnd: 0.102,
        silenceEnd: 0.32,
      },
      {
        wave: 'sine',
        start: 0.18,
        stop: 0.55,
        frequency: 1046.5,
        peak: 0.11,
        attackEnd: 0.192,
        silenceEnd: 0.55,
      },
    ],
  },
  {
    id: 'deep-settle',
    label: 'Deep settle',
    hint: 'Low two-note triangle',
    cleanupMs: 1000,
    tones: [
      {
        wave: 'triangle',
        start: 0,
        stop: 0.45,
        frequency: 293.66,
        peak: 0.12,
        attackEnd: 0.015,
        silenceEnd: 0.45,
      },
      {
        wave: 'triangle',
        start: 0.2,
        stop: 0.8,
        frequency: 220,
        peak: 0.13,
        attackEnd: 0.215,
        silenceEnd: 0.8,
      },
    ],
  },
  {
    id: 'double-pulse',
    label: 'Double pulse',
    hint: 'Two short soft pips',
    cleanupMs: 550,
    tones: [
      {
        wave: 'sine',
        start: 0,
        stop: 0.14,
        frequency: 740,
        peak: 0.11,
        attackEnd: 0.01,
        silenceEnd: 0.14,
      },
      {
        wave: 'sine',
        start: 0.18,
        stop: 0.34,
        frequency: 740,
        peak: 0.1,
        attackEnd: 0.19,
        silenceEnd: 0.34,
      },
    ],
  },
  {
    id: 'glass-tap',
    label: 'Glass tap',
    hint: 'Crisp high tap',
    cleanupMs: 500,
    tones: [
      { wave: 'sine', start: 0, stop: 0.24, frequency: 1318.51, peak: 0.09, attackEnd: 0.008, silenceEnd: 0.24 },
      { wave: 'sine', start: 0.03, stop: 0.32, frequency: 1760, peak: 0.06, attackEnd: 0.04, silenceEnd: 0.32 },
    ],
  },
  {
    id: 'warm-call',
    label: 'Warm call',
    hint: 'Two-note warm sine',
    cleanupMs: 850,
    tones: [
      { wave: 'sine', start: 0, stop: 0.4, frequency: 392, peak: 0.12, attackEnd: 0.02, silenceEnd: 0.4 },
      { wave: 'sine', start: 0.14, stop: 0.65, frequency: 587.33, peak: 0.12, attackEnd: 0.16, silenceEnd: 0.65 },
    ],
  },
  {
    id: 'echo-ping',
    label: 'Echo ping',
    hint: 'Two quick bell pings',
    cleanupMs: 750,
    tones: [
      { wave: 'sine', start: 0, stop: 0.28, frequency: 987.77, peak: 0.1, attackEnd: 0.01, silenceEnd: 0.28 },
      { wave: 'sine', start: 0.22, stop: 0.55, frequency: 987.77, peak: 0.07, attackEnd: 0.23, silenceEnd: 0.55 },
    ],
  },
  {
    id: 'closing-chord',
    label: 'Closing chord',
    hint: 'Two-note closing harmony',
    cleanupMs: 900,
    tones: [
      { wave: 'triangle', start: 0, stop: 0.55, frequency: 440, peak: 0.11, attackEnd: 0.015, silenceEnd: 0.55 },
      { wave: 'triangle', start: 0.06, stop: 0.7, frequency: 659.25, peak: 0.1, attackEnd: 0.075, silenceEnd: 0.7 },
    ],
  },
];

const PRESETS_BY_ID = new Map(NOTIFICATION_SOUND_PRESETS.map((preset) => [preset.id, preset]));

export function notificationSoundPreset(id: string): NotificationSoundPreset | undefined {
  return PRESETS_BY_ID.get(id);
}

export function defaultSoundForSlot(slot: NotificationSoundSlot): string {
  return slot === 'done' ? DEFAULT_DONE_SOUND_ID : DEFAULT_WAIT_SOUND_ID;
}

export function customSoundChoice(id: string): string {
  return `${CUSTOM_SOUND_PREFIX}${id}`;
}

export function customSoundIdFromChoice(choice: string): string | null {
  if (!choice.startsWith(CUSTOM_SOUND_PREFIX)) return null;
  const id = choice.slice(CUSTOM_SOUND_PREFIX.length).trim();
  return id || null;
}

export function notificationSoundFileUrl(id: string): string {
  return `${NOTIFICATION_SOUNDS_ROUTE}?id=${encodeURIComponent(id)}`;
}

/** The generated WAV asset for a built-in preset, or null for an uploaded sound. */
export function notificationSoundAssetFile(choice: string): string | null {
  if (!notificationSoundPreset(choice)) return null;
  if (choice === DEFAULT_DONE_SOUND_ID) return 'kabmo_notification.wav';
  if (choice === DEFAULT_WAIT_SOUND_ID) return 'kabmo_attention.wav';
  return `kabmo_${choice.replace(/-/g, '_')}.wav`;
}

/** Unknown or malformed choices fall back to the slot's default preset. */
export function resolveNotificationSoundChoice(choice: unknown, slot: NotificationSoundSlot): string {
  if (typeof choice === 'string') {
    if (notificationSoundPreset(choice)) return choice;
    if (customSoundIdFromChoice(choice)) return choice;
  }
  return defaultSoundForSlot(slot);
}
