/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** Sound preferences, split out of `SettingsState` to keep that file under the line ceiling. */
export interface NotificationSoundSettings {
  /** Legacy master key; `chatCompletionSound` takes precedence when both exist. */
  soundAlerts: boolean;
  /** Whether notification sounds play at all, for both done and wait-answer cues. */
  chatCompletionSound: boolean;
  /** Console notification sound volume as a 0–100 percent; clamped at use time. */
  notificationSoundVolume: number;
  /** Built-in preset id or `custom:<id>` for a finished run (and failure). */
  notificationSoundDone: string;
  /** Built-in preset id or `custom:<id>` for an agent blocked on an answer. */
  notificationSoundWait: string;
}
