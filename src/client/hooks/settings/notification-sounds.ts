/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The saved uploaded sounds: list, upload once, delete.
 *
 * The library lives on the server, so opening another tab or returning days
 * later keeps every upload selectable. A failed action reports a sentence and
 * leaves the existing list intact; it never pretends the upload succeeded.
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import {
  MAX_CUSTOM_SOUND_BYTES,
  NOTIFICATION_SOUNDS_ROUTE,
  type NotificationSoundRecord,
} from '@/shared/lib/notifications/sound-catalog';
import { normalizeUploadedSound } from '@/client/lib/notifications/sound-file';

export interface NotificationSoundLibrary {
  sounds: NotificationSoundRecord[];
  loading: boolean;
  busy: boolean;
  error: string | null;
  reload: () => Promise<void>;
  upload: (file: File) => Promise<NotificationSoundRecord | null>;
  remove: (id: string) => Promise<boolean>;
}

function errorMessage(record: Record<string, unknown> | null, fallback: string): string {
  return typeof record?.error === 'string' ? record.error : fallback;
}

async function responseRecord(response: Response): Promise<Record<string, unknown> | null> {
  const parsed: unknown = await response.json().catch(() => null);
  return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null;
}

export function useNotificationSoundLibrary(): NotificationSoundLibrary {
  const [sounds, setSounds] = useState<NotificationSoundRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(NOTIFICATION_SOUNDS_ROUTE);
      const record = await responseRecord(response);
      if (!response.ok) {
        setError(errorMessage(record, `The sounds route answered ${response.status}.`));
        return;
      }
      if (!Array.isArray(record?.sounds)) {
        setError('The sounds route answered without a sound list.');
        return;
      }
      setSounds(record.sounds as NotificationSoundRecord[]);
      setError(null);
    } catch {
      setError('Could not read the saved sounds from the server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const upload = useCallback(async (file: File) => {
    if (file.size === 0) {
      setError('That file is empty.');
      return null;
    }
    if (file.size > MAX_CUSTOM_SOUND_BYTES) {
      setError(`Each sound must be ${MAX_CUSTOM_SOUND_BYTES / (1024 * 1024)} MB or smaller.`);
      return null;
    }
    setBusy(true);
    try {
      let prepared: File;
      try {
        prepared = await normalizeUploadedSound(file);
      } catch (error) {
        setError(error instanceof Error ? error.message : 'That audio file could not be prepared.');
        return null;
      }
      const form = new FormData();
      form.set('file', prepared, prepared.name);
      form.set('name', file.name);
      const response = await fetch(NOTIFICATION_SOUNDS_ROUTE, { method: 'POST', body: form });
      const record = await responseRecord(response);
      if (!response.ok) {
        setError(errorMessage(record, `The upload answered ${response.status}.`));
        return null;
      }
      const sound = record?.sound as NotificationSoundRecord | undefined;
      if (!sound || typeof sound.id !== 'string') {
        setError('The upload answered without the saved sound.');
        return null;
      }
      setSounds((previous) => [sound, ...previous.filter((entry) => entry.id !== sound.id)]);
      setError(null);
      return sound;
    } catch {
      setError('Could not upload the sound to the server.');
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const remove = useCallback(async (id: string) => {
    setBusy(true);
    try {
      const response = await fetch(NOTIFICATION_SOUNDS_ROUTE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id }),
      });
      const record = await responseRecord(response);
      if (!response.ok) {
        setError(errorMessage(record, `The delete answered ${response.status}.`));
        return false;
      }
      setSounds((previous) => previous.filter((entry) => entry.id !== id));
      setError(null);
      return true;
    } catch {
      setError('Could not delete the sound from the server.');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { sounds, loading, busy, error, reload, upload, remove };
}
