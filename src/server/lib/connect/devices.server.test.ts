/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The last-connect timestamp.
 *
 * The Settings page reads `last_seen_at` as "Last connect", and the only writer
 * that fires on ordinary use is the auth gate's `markDeviceConnected`. Pairing
 * alone is not a connect: a device that redeemed a code but never opened the
 * console must stay unmarked, which is what the first case pins.
 *
 * The throttle is deliberate — the gate runs on every request, so a write per
 * frame would be a database write in front of every page load. The second case
 * pins that a burst of requests moves the timestamp once.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { getDb } from '@/server/db.server';
import {
  ensureConnectSchema,
  listPairedDevices,
  markDeviceConnected,
  mintDeviceToken,
  revokeDevice,
} from '@/server/lib/connect/devices.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';

beforeEach(async () => {
  await isolateDb();
  globalThis.__kabmoDeviceMarks = new Map();
  globalThis.__kabmoDeviceTokens = new Map();
  await ensureConnectSchema(await getDb());
});

afterEach(async () => {
  await releaseDb();
});

describe('last connect', () => {
  test('a freshly paired device has not connected yet', async () => {
    await mintDeviceToken({ name: 'Phone', platform: 'ios' });
    const [device] = await listPairedDevices();
    expect(device?.lastSeenAt).toBeNull();
  });

  test('a token use records the time', async () => {
    const device = await mintDeviceToken({ name: 'Phone', platform: 'ios' });
    const before = Date.now();
    await markDeviceConnected(device.id);

    const [listed] = await listPairedDevices();
    expect(listed?.lastSeenAt).not.toBeNull();
    const at = Date.parse(listed?.lastSeenAt ?? '');
    expect(at).toBeGreaterThanOrEqual(before);
    expect(at).toBeLessThanOrEqual(Date.now());
  });

  test('each account sees and revokes only its own devices', async () => {
    await mintDeviceToken({ name: 'Root phone', platform: 'ios', accountId: 'root' });
    const alice = await mintDeviceToken({ name: 'Alice phone', platform: 'android', accountId: 'alice' });

    expect((await listPairedDevices('root')).map((device) => device.name)).toEqual(['Root phone']);
    expect((await listPairedDevices('alice')).map((device) => device.name)).toEqual(['Alice phone']);
    expect(await revokeDevice(alice.id, 'root')).toBe(false);
    expect(await revokeDevice(alice.id, 'alice')).toBe(true);
    expect(await listPairedDevices('alice')).toHaveLength(0);
  });

  test('rows paired before accounts existed are visible to the root account', async () => {
    const db = await getDb();
    await db.exec('DROP TABLE paired_devices');
    await db.exec(`
      CREATE TABLE paired_devices (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        platform TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        route TEXT,
        rtt_ms INTEGER,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER,
        revoked_at INTEGER
      );
    `);
    await db.run(
      `INSERT INTO paired_devices (id, name, platform, token_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      ['legacy-1', 'Android device', 'android', 'hash-1', Date.now()],
    );

    await ensureConnectSchema(db);

    const listed = await listPairedDevices('root');
    expect(listed.map((device) => device.id)).toEqual(['legacy-1']);
  });

  test('a burst of requests moves the timestamp once per window', async () => {
    const device = await mintDeviceToken({ name: 'Phone', platform: 'ios' });
    await markDeviceConnected(device.id);
    const first = (await listPairedDevices())[0]?.lastSeenAt;

    await markDeviceConnected(device.id);
    await markDeviceConnected(device.id);

    expect((await listPairedDevices())[0]?.lastSeenAt).toBe(first ?? null);
  });
});
