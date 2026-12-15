/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Settings → Notification Sounds: upload once, list later, serve bytes, delete.
 *
 * The persisted bytes and the settings choice that names them are one contract:
 * switching sounds must never require another upload, and deleting a selected
 * upload must leave a valid default rather than a dangling `custom:` id.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { getDb } from '@/server/db.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { loader, action } from '@/server/routes/settings/notification-sounds';
import { writeNotificationSound } from '@/server/lib/notifications/sound-store.server';
import { isPlainObject, mergeSettingsJson, readSettingsJson } from '@kabmo-labs/kabmo-settings/store';
import { SETTINGS_BLOB_KEY } from '@/shared/lib/settings/keys';
import {
  DEFAULT_DONE_SOUND_ID,
  DEFAULT_WAIT_SOUND_ID,
  MAX_CUSTOM_SOUND_BYTES,
  NOTIFICATION_SOUND_SETTING_KEYS,
  customSoundChoice,
} from '@/shared/lib/notifications/sound-catalog';

const API = 'http://localhost/api/settings/notification-sounds';
const WAV = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
]);
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00]);

function pcm16Wav(samples: readonly number[]): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const write = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) bytes[offset + index] = text.charCodeAt(index);
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => view.setInt16(44 + index * 2, Math.round(sample * 32767), true));
  return bytes;
}

beforeEach(async () => {
  await isolateDb();
  delete Bun.env.MOCK;
});

afterEach(async () => {
  await releaseDb();
});

function uploadRequest(file: File, name?: string, origin = 'http://localhost'): Request {
  const form = new FormData();
  form.set('file', file);
  if (name !== undefined) form.set('name', name);
  return new Request(API, {
    method: 'POST',
    headers: { origin, host: 'localhost' },
    body: form,
  });
}

function jsonRequest(body: unknown, origin = 'http://localhost'): Request {
  return new Request(API, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin, host: 'localhost' },
    body: JSON.stringify(body),
  });
}

async function runAction(request: Request): Promise<Response> {
  return (await action({ request, params: {} } as never)) as Response;
}

async function listSounds(): Promise<Record<string, any>> {
  const response = (await loader({ request: new Request(API) } as never)) as Response;
  return (await response.json()) as Record<string, any>;
}

async function uploadWav(name = 'soft-bell'): Promise<Record<string, any>> {
  const response = await runAction(uploadRequest(new File([WAV], `${name}.wav`, { type: 'audio/wav' })));
  expect(response.status).toBe(200);
  return ((await response.json()) as Record<string, any>).sound;
}

describe('upload and saved library', () => {
  test('an upload is served by id and stays listed on a later request', async () => {
    const sound = await uploadWav();
    expect(sound.name).toBe('soft-bell');
    expect(sound.mime).toBe('audio/wav');
    expect(sound.size).toBe(WAV.byteLength);
    expect(sound.url).toBe(`/api/settings/notification-sounds?id=${encodeURIComponent(sound.id)}`);

    const listed = await listSounds();
    expect(listed.sounds).toHaveLength(1);
    expect(listed.sounds[0]).toMatchObject({ id: sound.id, name: 'soft-bell', mime: 'audio/wav' });

    const served = (await loader({
      request: new Request(`${API}?id=${encodeURIComponent(sound.id)}`),
    } as never)) as Response;
    expect(served.status).toBe(200);
    expect(served.headers.get('content-type')).toBe('audio/wav');
    expect(served.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(WAV);
  });

  test('a PCM16 WAV is loudness-normalized on upload and on legacy read', async () => {
    const quiet = pcm16Wav([0, 0.05, -0.05, 0]);
    const uploaded = await runAction(uploadRequest(new File([quiet], 'quiet.wav', { type: 'audio/wav' })));
    const sound = ((await uploaded.json()) as Record<string, any>).sound;
    const served = (await loader({
      request: new Request(`${API}?id=${encodeURIComponent(sound.id)}`),
    } as never)) as Response;
    const servedBytes = new Uint8Array(await served.arrayBuffer());
    expect(servedBytes).not.toEqual(quiet);
    expect(new DataView(servedBytes.buffer).getInt16(46, true)).toBe(5898);

    const db = await getDb();
    await writeNotificationSound(db, {
      id: 'legacy-quiet',
      name: 'Legacy quiet',
      mime: 'audio/wav',
      bytes: quiet,
      createdAt: Date.now(),
    });
    const legacy = (await loader({
      request: new Request(`${API}?id=legacy-quiet`),
    } as never)) as Response;
    const legacyBytes = new Uint8Array(await legacy.arrayBuffer());
    expect(new DataView(legacyBytes.buffer).getInt16(46, true)).toBe(5898);
  });

  test('the magic bytes decide the type, not the browser MIME or filename', async () => {
    const response = await runAction(
      uploadRequest(new File([MP3], 'clip.mp3', { type: 'text/plain' })),
    );
    expect(response.status).toBe(200);
    const sound = ((await response.json()) as Record<string, any>).sound;
    expect(sound.mime).toBe('audio/mpeg');

    const served = (await loader({
      request: new Request(`${API}?id=${encodeURIComponent(sound.id)}`),
    } as never)) as Response;
    expect(served.headers.get('content-type')).toBe('audio/mpeg');
  });

  test('a display name loses its path and extension and is bounded', async () => {
    const response = await runAction(
      uploadRequest(new File([WAV], 'x.wav', { type: 'audio/wav' }), 'folder/My Bell.wav'),
    );
    const sound = ((await response.json()) as Record<string, any>).sound;
    expect(sound.name).toBe('My Bell');
  });

  test('a non-audio file is refused even when it claims audio/wav', async () => {
    const response = await runAction(
      uploadRequest(new File(['<script>alert(1)</script>'], 'evil.wav', { type: 'audio/wav' })),
    );
    expect(response.status).toBe(400);
    expect(await listSounds()).toEqual({ sounds: [] });
  });

  test('an empty or oversized upload is refused', async () => {
    const empty = await runAction(uploadRequest(new File([], 'empty.wav', { type: 'audio/wav' })));
    expect(empty.status).toBe(400);

    const huge = await runAction(
      uploadRequest(new File([new Uint8Array(MAX_CUSTOM_SOUND_BYTES + 1)], 'huge.wav', { type: 'audio/wav' })),
    );
    expect(huge.status).toBe(413);
    expect(await listSounds()).toEqual({ sounds: [] });
  });

  test('a cross-origin upload or delete is refused', async () => {
    const upload = await runAction(
      uploadRequest(new File([WAV], 'bell.wav'), undefined, 'https://evil.example'),
    );
    expect(upload.status).toBe(403);
    expect(await listSounds()).toEqual({ sounds: [] });

    const sound = await uploadWav();
    const del = await runAction(
      jsonRequest({ action: 'delete', id: sound.id }, 'https://evil.example'),
    );
    expect(del.status).toBe(403);
    expect((await listSounds()).sounds).toHaveLength(1);
  });
});

describe('delete', () => {
  test('removes the bytes and resets choices that named the deleted sound', async () => {
    const sound = await uploadWav();
    const choice = customSoundChoice(sound.id);
    const db = await getDb();
    await mergeSettingsJson(db, SETTINGS_BLOB_KEY, {
      [NOTIFICATION_SOUND_SETTING_KEYS.done]: choice,
      [NOTIFICATION_SOUND_SETTING_KEYS.wait]: choice,
    });

    const removed = await runAction(jsonRequest({ action: 'delete', id: sound.id }));
    expect(removed.status).toBe(200);
    expect(await listSounds()).toEqual({ sounds: [] });

    const served = (await loader({
      request: new Request(`${API}?id=${encodeURIComponent(sound.id)}`),
    } as never)) as Response;
    expect(served.status).toBe(404);

    const stored = await readSettingsJson<unknown>(db, SETTINGS_BLOB_KEY, {});
    expect(isPlainObject(stored)).toBe(true);
    const blob = stored as Record<string, unknown>;
    expect(blob[NOTIFICATION_SOUND_SETTING_KEYS.done]).toBe(DEFAULT_DONE_SOUND_ID);
    expect(blob[NOTIFICATION_SOUND_SETTING_KEYS.wait]).toBe(DEFAULT_WAIT_SOUND_ID);
  });

  test('leaves a different selected sound alone', async () => {
    const sound = await uploadWav();
    const db = await getDb();
    await mergeSettingsJson(db, SETTINGS_BLOB_KEY, {
      [NOTIFICATION_SOUND_SETTING_KEYS.done]: 'soft-bell',
    });

    await runAction(jsonRequest({ action: 'delete', id: sound.id }));
    const stored = await readSettingsJson<Record<string, unknown>>(db, SETTINGS_BLOB_KEY, {});
    expect(stored[NOTIFICATION_SOUND_SETTING_KEYS.done]).toBe('soft-bell');
  });

  test('unknown id, unknown action and non-POST verbs are refused with their reason', async () => {
    const missing = await runAction(jsonRequest({ action: 'delete', id: 'missing' }));
    expect(missing.status).toBe(404);

    const nonsense = await runAction(jsonRequest({ action: 'nonsense' }));
    expect(nonsense.status).toBe(400);

    const wrongVerb = (await action({
      request: new Request(API),
      params: {},
    } as never)) as Response;
    expect(wrongVerb.status).toBe(405);
  });
});
