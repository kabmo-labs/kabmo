/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { createDecipheriv, createECDH, randomBytes } from 'node:crypto';
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDb } from '@/server/db.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { removeDir } from '@/test-support/remove-dir';
import { ensurePushSchema } from '@/server/lib/notifications/push-schema.server';
import {
  createNtfyChannel,
  deliverNotificationToPush,
  deliverNotificationToNtfy,
  listExternalChannels,
  listPushSubscriptions,
  savePushSubscription,
  sendWebPush,
} from '@/server/lib/notifications/push.server';
import { encryptWebPushPayload, hkdfSha256, loadOrCreateVapidKeys } from '@/server/lib/notifications/push-crypto.server';
import type { NotificationEvent } from '@/shared/lib/notifications/events';

let dir: string;

beforeEach(async () => {
  await isolateDb();
  await ensurePushSchema(await getDb());
  dir = mkdtempSync(join(tmpdir(), 'kabmo-push-'));
  Bun.env.KABMO_DATA_DIR = dir;
});

afterEach(async () => {
  delete Bun.env.KABMO_DATA_DIR;
  await releaseDb();
  removeDir(dir);
});

const EVENT: NotificationEvent = {
  id: 1,
  kind: 'finish',
  sessionId: 's1',
  title: 'Fix tests',
  body: 'The run finished.',
  sound: 'default',
  at: 1,
};

function browserSubscription() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return {
    ecdh,
    p256dh: ecdh.getPublicKey().toString('base64url'),
    auth: auth.toString('base64url'),
  };
}

describe('web push', () => {
  test('writes VAPID keys with 0600 mode and returns a public key', () => {
    const keys = loadOrCreateVapidKeys();
    expect(keys.publicKey.length).toBeGreaterThan(60);
    const file = join(dir, 'vapid.json');
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(loadOrCreateVapidKeys().publicKey).toBe(keys.publicKey);
  });

  test('encrypts an RFC 8291 payload the browser can decrypt', async () => {
    const browser = browserSubscription();
    const saved = await savePushSubscription({
      endpoint: 'https://push.example/abc/def',
      keys: { p256dh: browser.p256dh, auth: browser.auth },
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const payload = { title: 'Hi', body: 'There', url: '/?sessionId=s1' };
    const encrypted = encryptWebPushPayload(
      Buffer.from(JSON.stringify(payload)),
      browser.p256dh,
      browser.auth,
    );
    const salt = encrypted.subarray(0, 16);
    const idLength = encrypted.readUInt8(20);
    const asPublic = encrypted.subarray(21, 21 + idLength);
    const ciphertext = encrypted.subarray(21 + idLength);
    const shared = browser.ecdh.computeSecret(asPublic);
    const userPublic = Buffer.from(browser.p256dh, 'base64url');
    const auth = Buffer.from(browser.auth, 'base64url');
    const ikm = hkdfSha256(auth, shared, Buffer.concat([Buffer.from('WebPush: info\0'), userPublic, asPublic]), 32);
    const cek = hkdfSha256(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
    const nonce = hkdfSha256(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
    const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
    decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
    const plain = Buffer.concat([decipher.update(ciphertext.subarray(0, ciphertext.length - 16)), decipher.final()]);
    expect(plain[plain.length - 1]).toBe(0x02);
    expect(JSON.parse(plain.subarray(0, plain.length - 1).toString())).toEqual(payload);
  });

  test('delivers a notification with VAPID authorization and logs the result', async () => {
    const browser = browserSubscription();
    await savePushSubscription({
      endpoint: 'https://push.example/abc/def',
      keys: { p256dh: browser.p256dh, auth: browser.auth },
    });
    const calls: Array<{ url: string; headers: Record<string, string>; body: unknown }> = [];
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), headers: Object.fromEntries(new Headers(init?.headers).entries()), body: init?.body });
      return new Response(null, { status: 201 });
    }) as typeof fetch;
    const result = await deliverNotificationToPush(EVENT, fakeFetch);
    expect(result).toEqual({ attempted: 1, delivered: 1, failed: 0 });
    expect(calls[0]?.url).toBe('https://push.example/abc/def');
    expect(calls[0]?.headers.authorization).toStartWith('vapid t=');
    expect(calls[0]?.headers['content-encoding']).toBe('aes128gcm');
    const listed = await listPushSubscriptions();
    expect(listed[0]?.endpoint).not.toContain('/abc/def');
    expect(listed[0]?.failureCount).toBe(0);
  });

  test('sendWebPush reports a failed status instead of throwing', async () => {
    const browser = browserSubscription();
    const result = await sendWebPush(
      {
        id: 'x', endpoint: 'https://push.example/fail', p256dh: browser.p256dh, auth: browser.auth,
        userAgent: '', createdAt: 0, lastSuccessAt: null, failureCount: 0,
      },
      { title: 'x' },
      (async () => new Response(null, { status: 410 })) as unknown as typeof fetch,
    );
    expect(result).toMatchObject({ ok: false, status: 410 });
  });

  test('ntfy channel delivers title and session link', async () => {
    const created = await createNtfyChannel({ url: 'https://ntfy.example/', topic: 'kabmo-alerts' });
    expect(created.ok).toBe(true);
    expect((await listExternalChannels()).length).toBe(1);
    const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), headers: Object.fromEntries(new Headers(init?.headers).entries()), body: String(init?.body ?? '') });
      return new Response('ok');
    }) as typeof fetch;
    const result = await deliverNotificationToNtfy(EVENT, fakeFetch);
    expect(result).toEqual({ attempted: 1, delivered: 1, failed: 0 });
    expect(calls[0]?.url).toBe('https://ntfy.example/kabmo-alerts');
    expect(calls[0]?.headers.title).toBe('Fix tests');
    expect(calls[0]?.body).toContain('sessionId=s1');
  });
});
