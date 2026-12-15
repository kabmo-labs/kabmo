/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * GET  /api/settings/notification-sounds          — the saved custom sounds
 * GET  /api/settings/notification-sounds?id=<id>  — one sound's bytes
 * POST /api/settings/notification-sounds          — multipart upload, or `{action:'delete',id}`
 *
 * Bytes are validated by MAGIC BYTES, never the filename or the browser's MIME:
 * the uploaded file is untrusted, and the served response derives its own
 * content type. PCM16 WAVs are loudness-normalized before storing and when
 * serving a legacy row, so every shell plays the same source level before the
 * user's volume control. The stored name is display text only and is capped.
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs, LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { bodyBytes } from '@kabmo-labs/kabmo-bytes';
import { methodNotAllowed } from '@/server/lib/route-adapter';
import { isSameOriginRequest } from '@/server/lib/http/same-origin';
import { getDb } from '@/server/db.server';
import {
  deleteNotificationSound,
  listNotificationSounds,
  readNotificationSound,
  writeNotificationSound,
} from '@/server/lib/notifications/sound-store.server';
import { isPlainObject, mergeSettingsJson, readSettingsJson } from '@kabmo-labs/kabmo-settings/store';
import { SETTINGS_BLOB_KEY } from '@/shared/lib/settings/keys';
import {
  DEFAULT_DONE_SOUND_ID,
  DEFAULT_WAIT_SOUND_ID,
  MAX_CUSTOM_SOUND_BYTES,
  MAX_CUSTOM_SOUNDS,
  NOTIFICATION_SOUND_SETTING_KEYS,
  customSoundChoice,
  notificationSoundFileUrl,
} from '@/shared/lib/notifications/sound-catalog';
import { normalizePcm16Wav } from '@/shared/lib/notifications/wav-normalize';

const SOUND_HEADERS = {
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; sandbox",
} as const;

/** The accepted formats, identified by their first bytes. */
function sniffAudio(bytes: Uint8Array): string | null {
  const ascii = (start: number, length: number) =>
    String.fromCharCode(...bytes.subarray(start, start + length));
  if (bytes.byteLength >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE') return 'audio/wav';
  if (bytes.byteLength >= 3 && ascii(0, 3) === 'ID3') return 'audio/mpeg';
  if (bytes.byteLength >= 2) {
    const second = bytes[1] ?? 0;
    // MPEG audio frame sync: eleven 1 bits, with a real layer/bitrate below.
    if (bytes[0] === 0xff && (second & 0xe0) === 0xe0 && (second & 0x06) !== 0) return 'audio/mpeg';
  }
  if (bytes.byteLength >= 4 && ascii(0, 4) === 'OggS') return 'audio/ogg';
  if (bytes.byteLength >= 12 && ascii(4, 4) === 'ftyp') return 'audio/mp4';
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return 'audio/webm';
  }
  if (bytes.byteLength >= 4 && ascii(0, 4) === 'fLaC') return 'audio/flac';
  return null;
}

/** A display-only name: one line, no path, no extension, bounded. */
function soundName(raw: string): string {
  const base = raw.replace(/\\/g, '/').split('/').pop() ?? '';
  const withoutExtension = base.replace(/\.[A-Za-z0-9]{1,8}$/, '');
  const cleaned = (withoutExtension || base).replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 60) || 'Custom sound';
}

function isFileLike(value: FormDataEntryValue | null): value is File {
  return typeof value === 'object' && value !== null && 'arrayBuffer' in value && 'size' in value;
}

export async function loader({ request }: LoaderFunctionArgs): Promise<Response> {
  try {
    const db = await getDb();
    const id = new URL(request.url).searchParams.get('id')?.trim();
    if (id) {
      if (id.length > 100) return new Response('Sound not found', { status: 404 });
      const sound = await readNotificationSound(db, id);
      if (!sound) return new Response('Sound not found', { status: 404 });
      // Existing saved WAV uploads predate loudness normalization; normalize
      // them at the boundary so console and native shells hear one level.
      const bytes =
        sound.mime === 'audio/wav' ? (normalizePcm16Wav(sound.bytes) ?? sound.bytes) : sound.bytes;
      return new Response(bodyBytes(bytes), {
        headers: {
          'content-type': sound.mime,
          'content-length': String(bytes.byteLength),
          'cache-control': 'private, max-age=31536000, immutable',
          ...SOUND_HEADERS,
        },
      });
    }
    const sounds = (await listNotificationSounds(db)).map((sound) => ({
      ...sound,
      url: notificationSoundFileUrl(sound.id),
    }));
    return json({ sounds });
  } catch (error: unknown) {
    return json(
      { error: error instanceof Error ? error.message : 'Could not read the notification sounds.' },
      { status: 500 },
    );
  }
}

async function uploadSound(request: Request): Promise<Response> {
  const declared = Number(request.headers.get('content-length') ?? '');
  // Allow a little multipart envelope on top of the audio cap, before parsing.
  if (Number.isFinite(declared) && declared > MAX_CUSTOM_SOUND_BYTES + 256 * 1024) {
    return json({ error: `Each sound must be ${MAX_CUSTOM_SOUND_BYTES / (1024 * 1024)} MB or smaller.` }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: 'The upload could not be read as a file.' }, { status: 400 });
  }

  const file = form.get('file');
  if (!isFileLike(file)) return json({ error: 'Choose an audio file to upload.' }, { status: 400 });
  if (file.size === 0) return json({ error: 'That file is empty.' }, { status: 400 });
  if (file.size > MAX_CUSTOM_SOUND_BYTES) {
    return json({ error: `Each sound must be ${MAX_CUSTOM_SOUND_BYTES / (1024 * 1024)} MB or smaller.` }, { status: 413 });
  }

  const uploaded = new Uint8Array(await file.arrayBuffer());
  const mime = sniffAudio(uploaded);
  if (!mime) {
    return json(
      { error: 'Upload a WAV, MP3, OGG, M4A, WebM or FLAC audio file.' },
      { status: 400 },
    );
  }
  // The browser normalizes before upload, but a direct API upload is the same
  // boundary: store a normalized WAV when the bytes are PCM16.
  const bytes = mime === 'audio/wav' ? (normalizePcm16Wav(uploaded) ?? uploaded) : uploaded;

  const db = await getDb();
  const existing = await listNotificationSounds(db);
  if (existing.length >= MAX_CUSTOM_SOUNDS) {
    return json(
      { error: `You can save up to ${MAX_CUSTOM_SOUNDS} custom sounds. Delete one to upload another.` },
      { status: 400 },
    );
  }

  const requestedName = form.get('name');
  const name = soundName(typeof requestedName === 'string' && requestedName.trim() ? requestedName : file.name);
  const sound = await writeNotificationSound(db, {
    id: crypto.randomUUID(),
    name,
    mime,
    bytes,
    createdAt: Date.now(),
  });
  return json({ success: true, sound: { ...sound, url: notificationSoundFileUrl(sound.id) } });
}

async function deleteSound(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Expected a JSON delete request.' }, { status: 400 });
  }
  const record = isPlainObject(body) ? body : {};
  if (record.action !== 'delete') return json({ error: 'Unknown notification sound action.' }, { status: 400 });
  const id = typeof record.id === 'string' ? record.id.trim() : '';
  if (!id) return json({ error: 'A sound id is required.' }, { status: 400 });

  const db = await getDb();
  const deleted = await deleteNotificationSound(db, id);
  if (!deleted) return json({ error: 'That sound no longer exists.' }, { status: 404 });

  // A choice pointing at the removed sound falls back to the slot's default,
  // so another tab cannot keep a dead reference.
  const storedRaw = await readSettingsJson<unknown>(db, SETTINGS_BLOB_KEY, {});
  const stored = isPlainObject(storedRaw) ? storedRaw : {};
  const removedChoice = customSoundChoice(id);
  const reset: Record<string, string> = {};
  if (stored[NOTIFICATION_SOUND_SETTING_KEYS.done] === removedChoice) {
    reset[NOTIFICATION_SOUND_SETTING_KEYS.done] = DEFAULT_DONE_SOUND_ID;
  }
  if (stored[NOTIFICATION_SOUND_SETTING_KEYS.wait] === removedChoice) {
    reset[NOTIFICATION_SOUND_SETTING_KEYS.wait] = DEFAULT_WAIT_SOUND_ID;
  }
  if (Object.keys(reset).length > 0) await mergeSettingsJson(db, SETTINGS_BLOB_KEY, reset);

  return json({ success: true, deleted: id, reset });
}

export async function action({ request, params }: ActionFunctionArgs): Promise<Response> {
  if (request.method !== 'POST') return methodNotAllowed({ request, params }) as Response;
  if (!isSameOriginRequest(request)) {
    return json({ error: 'Cross-origin notification sound write rejected' }, { status: 403 });
  }

  try {
    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.toLowerCase().startsWith('multipart/form-data')) return await uploadSound(request);
    return await deleteSound(request);
  } catch (error: unknown) {
    return json(
      { error: error instanceof Error ? error.message : 'Could not change the notification sounds.' },
      { status: 500 },
    );
  }
}

