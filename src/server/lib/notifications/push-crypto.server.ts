/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Web Push cryptography: HKDF-SHA256, VAPID signing and RFC 8291 aes128gcm
 * payload encryption. Pure apart from the 0600 VAPID key file.
 */
import { createCipheriv, createECDH, createHmac, createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { getDataDir } from '@kabmo-labs/kabmo-paths/paths';

export interface VapidKeys {
  publicKey: string;
  privateJwk: Record<string, unknown>;
  subject: string;
}

export function b64url(value: Uint8Array | Buffer | string): string {
  return Buffer.from(value).toString('base64url');
}

function fromB64url(value: string): Buffer {
  return Buffer.from(value, 'base64url');
}

function hmac(key: Buffer, data: Buffer): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

/** HKDF-SHA256 extract+expand (RFC 5869), enough for Web Push's two expansions. */
export function hkdfSha256(salt: Buffer, ikm: Buffer, info: Buffer, length: number): Buffer {
  const prk = hmac(salt.length ? salt : Buffer.alloc(32, 0), ikm);
  const chunks: Buffer[] = [];
  let previous: Buffer = Buffer.alloc(0);
  let produced = 0;
  let counter = 1;
  while (produced < length) {
    previous = hmac(prk, Buffer.concat([previous, info, Buffer.from([counter])]));
    chunks.push(previous);
    produced += previous.length;
    counter += 1;
  }
  return Buffer.concat(chunks).subarray(0, length);
}

export function vapidPath(dataDir = getDataDir()): string {
  return path.join(dataDir, 'vapid.json');
}

/** Load or mint this install's VAPID keys (0600 file). */
export function loadOrCreateVapidKeys(dataDir = getDataDir()): VapidKeys {
  const file = vapidPath(dataDir);
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<VapidKeys>;
      if (typeof parsed.publicKey === 'string' && parsed.privateJwk) {
        return { publicKey: parsed.publicKey, privateJwk: parsed.privateJwk, subject: parsed.subject ?? 'mailto:kabmo@localhost' };
      }
    } catch {
      // Corrupt key file is regenerated; existing subscriptions fail their next
      // delivery and are reported rather than silently dropped.
    }
  }
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = pair.privateKey.export({ format: 'jwk' }) as Record<string, unknown>;
  const publicJwk = pair.publicKey.export({ format: 'jwk' }) as Record<string, unknown>;
  const raw = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(String(publicJwk.x), 'base64url'),
    Buffer.from(String(publicJwk.y), 'base64url'),
  ]);
  const keys: VapidKeys = { publicKey: raw.toString('base64url'), privateJwk: jwk, subject: 'mailto:kabmo@localhost' };
  writeFileSync(file, JSON.stringify(keys), { mode: 0o600 });
  chmodSync(file, 0o600);
  return keys;
}

/** Build the VAPID Authorization header for one endpoint. */
export function vapidAuthorization(endpoint: string, keys: VapidKeys, now = Date.now()): string {
  const url = new URL(endpoint);
  const header = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64url(JSON.stringify({ aud: url.origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: keys.subject }));
  const input = Buffer.from(`${header}.${payload}`);
  const privateKey = createPrivateKey({ key: keys.privateJwk as never, format: 'jwk' });
  const signature = sign('sha256', input, { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${header}.${payload}.${b64url(signature)}, k=${keys.publicKey}`;
}

/** Encrypt one payload per RFC 8291 (aes128gcm single record). */
export function encryptWebPushPayload(plaintext: Uint8Array, p256dh: string, auth: string): Buffer {
  const userPublic = fromB64url(p256dh);
  const authSecret = fromB64url(auth);
  const sender = createECDH('prime256v1');
  sender.generateKeys();
  const asPublic = sender.getPublicKey();
  const shared = sender.computeSecret(userPublic);
  const ikm = hkdfSha256(
    authSecret,
    shared,
    Buffer.concat([Buffer.from('WebPush: info\0'), userPublic, asPublic]),
    32,
  );
  const salt = randomBytes(16);
  const cek = hkdfSha256(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdfSha256(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const record = Buffer.concat([Buffer.from(plaintext), Buffer.from([0x02])]);
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  cipher.setAAD(Buffer.alloc(0));
  const encrypted = Buffer.concat([cipher.update(record), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, encrypted]);
}
