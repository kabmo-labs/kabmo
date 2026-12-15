/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Notification sounds: one master switch, two cues (done and waiting), and the
 * saved uploads both pickers share.
 *
 * Uploads live on the server and stay in the pickers, so choosing another sound
 * later never asks for the file again. A failed test, upload or delete is
 * stated in place; it is never reported as success.
 */

import { useState } from 'preact/hooks';
import { Loader2, Trash2, Volume2, VolumeX } from 'lucide-preact';
import type { SettingsState } from '@/shared/types';
import type { SearchSelectOption } from '@/client/components/common/search-select';
import {
  DEFAULT_DONE_SOUND_ID,
  DEFAULT_WAIT_SOUND_ID,
  NOTIFICATION_SOUND_PRESETS,
  NOTIFICATION_SOUND_SETTING_KEYS,
  customSoundChoice,
  resolveNotificationSoundChoice,
  type NotificationSoundRecord,
  type NotificationSoundSlot,
} from '@/shared/lib/notifications/sound-catalog';
import {
  MAX_NOTIFICATION_SOUND_VOLUME,
  MIN_NOTIFICATION_SOUND_VOLUME,
  clampNotificationSoundVolume,
} from '@/shared/lib/notifications/sound-volume';
import { playNotificationSoundChoice } from '@/client/hooks/ui/notification-sound';
import { useNotificationSoundLibrary } from '@/client/hooks/settings/notification-sounds';
import { Switch } from '@/client/components/settings/categories/notification-settings/Switch';
import { SoundPickerRow } from '@/client/components/settings/categories/notification-settings/SoundPickerRow';

interface SoundSectionProps {
  settings: SettingsState;
  onUpdate: (updater: Partial<SettingsState> | ((prev: SettingsState) => SettingsState)) => void;
}

function formatSoundSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function buildSoundOptions(sounds: readonly NotificationSoundRecord[]): SearchSelectOption[] {
  return [
    ...NOTIFICATION_SOUND_PRESETS.map((preset) => ({
      value: preset.id,
      label: preset.label,
      hint: preset.hint,
      group: 'Built-in',
    })),
    ...sounds.map((sound) => ({
      value: customSoundChoice(sound.id),
      label: sound.name,
      hint: `Saved upload · ${formatSoundSize(sound.size)}`,
      group: 'Uploaded',
    })),
  ];
}

export function SoundSection({ settings, onUpdate }: SoundSectionProps) {
  const library = useNotificationSoundLibrary();
  const [testing, setTesting] = useState<string | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<NotificationSoundSlot | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);

  const isSoundEnabled = settings.chatCompletionSound ?? settings.soundAlerts ?? true;
  const volume = clampNotificationSoundVolume(settings.notificationSoundVolume);
  const doneChoice = resolveNotificationSoundChoice(settings.notificationSoundDone, 'done');
  const waitChoice = resolveNotificationSoundChoice(settings.notificationSoundWait, 'wait');
  const options = buildSoundOptions(library.sounds);

  const runTest = async (key: string, choice: string, slot: NotificationSoundSlot) => {
    setTesting(key);
    setPlayError(null);
    setNotice(null);
    const ok = await playNotificationSoundChoice(choice, slot, volume);
    setTesting(null);
    if (!ok) setPlayError('That sound could not be played. Test it again or choose another sound.');
  };

  const handleUpload = async (slot: NotificationSoundSlot, file: File) => {
    setUploadingSlot(slot);
    setPlayError(null);
    setNotice(null);
    const sound = await library.upload(file);
    setUploadingSlot(null);
    if (!sound) return;
    onUpdate({ [NOTIFICATION_SOUND_SETTING_KEYS[slot]]: customSoundChoice(sound.id) });
    setNotice(
      `Saved "${sound.name}" and set it as the ${slot === 'done' ? 'Done' : 'Waiting for answer'} sound. It stays available for both cues.`,
    );
  };

  const handleDelete = async (sound: NotificationSoundRecord) => {
    setDeletingId(sound.id);
    setPlayError(null);
    setNotice(null);
    const removed = await library.remove(sound.id);
    setDeletingId(null);
    if (!removed) return;
    const removedChoice = customSoundChoice(sound.id);
    const patch: Partial<SettingsState> = {};
    if (settings.notificationSoundDone === removedChoice) patch.notificationSoundDone = DEFAULT_DONE_SOUND_ID;
    if (settings.notificationSoundWait === removedChoice) patch.notificationSoundWait = DEFAULT_WAIT_SOUND_ID;
    if (Object.keys(patch).length > 0) onUpdate(patch);
    setNotice(`Removed "${sound.name}".`);
  };

  const error = playError ?? library.error;

  return (
    <div className="bg-paper border border-ink/15 rounded-lg p-4 shadow-xs space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-md bg-ink/5 border border-ink/10 flex items-center justify-center flex-shrink-0 mt-0.5">
            {isSoundEnabled ? (
              <Volume2 size={16} className="text-ink" />
            ) : (
              <VolumeX size={16} className="text-ink/40" />
            )}
          </div>
          <div>
            <div className="text-sm font-semibold text-ink">Notification Sounds</div>
            <p className="text-ink/65 text-[11px] mt-1 leading-relaxed">
              A chime when a run finishes, and a distinct cue when an agent is blocked on your answer.
              Pick a built-in sound or upload your own; volume applies to both cues in the console.
            </p>
          </div>
        </div>

        <Switch
          label="Notification sounds"
          enabled={isSoundEnabled}
          onToggle={() => {
            const next = !isSoundEnabled;
            onUpdate({
              chatCompletionSound: next,
              soundAlerts: next,
            });
            if (next) void runTest('done-toggle', doneChoice, 'done');
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-ink/10 bg-canvas/40 px-3 py-2.5">
        <label htmlFor="notification-sound-volume" className="text-sm font-semibold text-ink">
          Volume
        </label>
        <input
          id="notification-sound-volume"
          type="range"
          min={MIN_NOTIFICATION_SOUND_VOLUME}
          max={MAX_NOTIFICATION_SOUND_VOLUME}
          step={1}
          value={volume}
          aria-label="Notification sound volume"
          onChange={(event) =>
            onUpdate({
              notificationSoundVolume: clampNotificationSoundVolume(Number(event.currentTarget.value)),
            })
          }
          className="min-w-[8rem] flex-1 accent-ink cursor-pointer"
        />
        <span className="w-9 text-right text-[11px] tabular-nums text-ink/70" aria-hidden="true">
          {volume}%
        </span>
      </div>

      <div className="grid gap-3">
        <SoundPickerRow
          title="Done sound"
          description="Plays when a run finishes or fails."
          pickerLabel="Done sound"
          value={doneChoice}
          options={options}
          onChange={(value) => onUpdate({ notificationSoundDone: value })}
          onTest={() => void runTest('done', doneChoice, 'done')}
          testing={testing === 'done' || testing === 'done-toggle'}
          onUpload={(file) => void handleUpload('done', file)}
          uploading={uploadingSlot === 'done'}
          uploadDisabled={library.busy}
        />
        <SoundPickerRow
          title="Waiting for answer"
          description="Plays when an agent asks a question or waits for approval."
          pickerLabel="Waiting for answer sound"
          value={waitChoice}
          options={options}
          onChange={(value) => onUpdate({ notificationSoundWait: value })}
          onTest={() => void runTest('wait', waitChoice, 'wait')}
          testing={testing === 'wait'}
          onUpload={(file) => void handleUpload('wait', file)}
          uploading={uploadingSlot === 'wait'}
          uploadDisabled={library.busy}
        />
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-start gap-2 rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-[11px] text-error-text">
          <span className="min-w-0 flex-1">{error}</span>
          {library.error && (
            <button
              type="button"
              onClick={() => void library.reload()}
              className="rounded border border-error/40 px-2 py-0.5 font-medium hover:bg-error/10 cursor-pointer"
            >
              Try again
            </button>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="text-[11px] text-ink/70">
          {notice}
        </p>
      )}

      <div className="pt-3 border-t border-ink/10 space-y-2">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/50 pb-0.5">
            Saved sounds
          </div>
          <p className="text-ink/60 text-[11px] leading-relaxed">
            Uploads stay on the server. Pick one here for either cue without uploading it again.
          </p>
        </div>

        {library.loading ? (
          <div className="flex items-center gap-2 py-1 text-[11px] text-ink/55">
            <Loader2 size={13} className="animate-spin" />
            <span>Loading saved sounds…</span>
          </div>
        ) : library.sounds.length === 0 ? (
          <p className="rounded-md border border-ink/10 bg-canvas/40 px-3 py-2 text-[11px] text-ink/55">
            No saved sounds yet. Use Upload on either cue to add one; it will stay here for both.
          </p>
        ) : (
          <div className="space-y-1.5">
            {library.sounds.map((sound) => {
              const choice = customSoundChoice(sound.id);
              const isDeleting = deletingId === sound.id;
              return (
                <div
                  key={sound.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-ink/10 bg-canvas/40 px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-medium text-ink">{sound.name}</div>
                    <div className="text-[10px] font-mono text-ink/45">
                      {formatSoundSize(sound.size)} · {sound.mime}
                    </div>
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void runTest(choice, choice, 'done')}
                      disabled={isDeleting}
                      aria-label={`Play ${sound.name}`}
                      title="Play"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-ink/15 bg-paper text-ink/70 hover:border-ink/35 hover:text-ink cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {testing === choice ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Volume2 size={13} />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(sound)}
                      disabled={isDeleting || library.busy}
                      aria-label={`Delete ${sound.name}`}
                      title="Delete"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-ink/15 bg-paper text-ink/50 hover:border-error/40 hover:bg-error/10 hover:text-error-text cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isDeleting ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="text-[10px] leading-relaxed text-ink/50">
        Sounds are loudness-normalized before the volume control. Console cues play at the
        volume above; native shell notification banners play the selected sound through the
        system notification channel at your device volume.
      </p>
    </div>
  );
}
