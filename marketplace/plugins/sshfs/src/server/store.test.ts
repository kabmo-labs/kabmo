/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The on-disk records: what a mount view may expose, what a removal prunes, and
 * what an import merges. A secret leaking into a view is the failure this file
 * exists to catch.
 */

import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ConfigStore } from './store';
import type { SshFsConfig } from '../protocol';

const roots: string[] = [];

async function store(): Promise<ConfigStore> {
  const dir = await mkdtemp(join(tmpdir(), 'sshfs-store-'));
  roots.push(dir);
  return new ConfigStore(dir);
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const prod: SshFsConfig = { name: 'prod', host: '10.0.0.5', user: 'deploy', root: '/srv/app' };

describe('ConfigStore', () => {
  test('an empty directory reads as no mounts', async () => {
    const snapshot = await (await store()).load();
    expect(snapshot.configs).toEqual([]);
    expect(snapshot.secrets).toEqual({});
  });

  test('a view carries hasPassword and never the password itself', async () => {
    const records = await store();
    await records.saveConfigs([prod]);
    await records.setPassword('prod', 'hunter2');
    const views = await records.views((name) => name === 'prod');
    expect(views).toHaveLength(1);
    expect(views[0]?.hasPassword).toBe(true);
    expect(views[0]?.connected).toBe(true);
    expect(JSON.stringify(views)).not.toContain('hunter2');
  });

  test('clearing the password removes the secret entry', async () => {
    const records = await store();
    await records.saveConfigs([prod]);
    await records.setPassword('prod', 'hunter2');
    const stillThere = await records.setPassword('prod', null);
    expect(stillThere).toBe(false);
    const views = await records.views(() => false);
    expect(views[0]?.hasPassword).toBe(false);
  });

  test('removing a mount prunes its secret', async () => {
    const records = await store();
    await records.saveConfigs([prod]);
    await records.setPassword('prod', 'hunter2');
    await records.saveConfigs([]);
    const raw = JSON.parse(await readFile(join(records.dir, 'secrets.json'), 'utf8')) as Record<string, unknown>;
    expect(raw).toEqual({});
  });

  test('a save refuses two mounts with one name', async () => {
    const records = await store();
    await expect(records.saveConfigs([prod, { ...prod, host: '10.0.0.6' }])).rejects.toThrow('duplicate');
  });

  test('import merges by name and carries the file secret', async () => {
    const records = await store();
    await records.saveConfigs([prod]);
    const result = await records.importConfigs([
      { ...prod, user: 'ops', secrets: { password: 'from-file' } },
      { name: 'stage', host: '10.0.0.6' },
    ]);
    expect(result.added).toBe(1);
    expect(result.updated).toBe(1);
    const views = await records.views(() => false);
    expect(views.map((view) => view.user)).toContain('ops');
    expect(views.find((view) => view.name === 'prod')?.hasPassword).toBe(true);
  });

  test('export is a credentials file: it states the password on purpose', async () => {
    const records = await store();
    await records.saveConfigs([prod]);
    await records.setPassword('prod', 'hunter2');
    const exported = JSON.parse(await records.exportAll()) as { configs: Array<{ secrets?: { password?: string } }> };
    expect(exported.configs[0]?.secrets?.password).toBe('hunter2');
  });

  test('a host key is remembered once and read back', async () => {
    const records = await store();
    expect(await records.hostKey('10.0.0.5:22')).toBeUndefined();
    await records.rememberHostKey('10.0.0.5:22', 'SHA256:abc');
    expect(await records.hostKey('10.0.0.5:22')).toBe('SHA256:abc');
  });
});
