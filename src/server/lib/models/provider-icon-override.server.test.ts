/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Provider marks assigned in `models.yml` (`providerIcons`).
 *
 * Isolated DB because the synced picture is written to `provider_icons`, and a
 * temp agent dir because the parser resolves a relative picture path against
 * the file's own directory.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { getDb } from '@/server/db.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { removeDir } from '@/test-support/remove-dir';
import { ensureProviderIconSchema } from '@/server/lib/models/provider-icon-store.server';
import {
  parseProviderIcons,
  syncProviderIconOverrides,
} from '@/server/lib/models/provider-icon-override.server';
import { stampProviderIcons } from '@/server/lib/models/provider-icon.server';
import type { ProviderItem } from '@/shared/types';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
let home: string;
let previousAgentDir: string | undefined;

beforeEach(async () => {
  await isolateDb();
  await ensureProviderIconSchema(await getDb());
  home = mkdtempSync(join(tmpdir(), 'kabmo-icon-override-'));
  previousAgentDir = Bun.env.PI_CODING_AGENT_DIR;
  Bun.env.PI_CODING_AGENT_DIR = join(home, '.omp', 'agent');
});

afterEach(async () => {
  if (previousAgentDir === undefined) delete Bun.env.PI_CODING_AGENT_DIR;
  else Bun.env.PI_CODING_AGENT_DIR = previousAgentDir;
  removeDir(home);
  await releaseDb();
});

async function writeAgentFile(name: string, body: string | Uint8Array): Promise<string> {
  const path = join(home, '.omp', 'agent', name);
  await Bun.write(path, body);
  return path;
}

function provider(slug: string): ProviderItem {
  return {
    id: `omp-native-${slug}`,
    name: slug,
    slug,
    icon: slug,
    status: 'connected',
    configuredIn: 'models.yml',
    inModelsYml: true,
    models: [],
  };
}

describe('parseProviderIcons', () => {
  test('names, pictures and relative paths are read; junk is not', () => {
    const parsed = parseProviderIcons({
      acme: 'provider:openai',
      bare: 'openai',
      gateway: 'provider-icons/gateway.png',
      home: '~/icons/home.png',
      blank: '   ',
      pathLike: 'some/icon',
      object: { icon: 'openai' },
    }, '/work/agent', '/Users/me');

    expect(parsed.get('acme')).toEqual({ kind: 'icon', name: 'openai' });
    expect(parsed.get('bare')).toEqual({ kind: 'icon', name: 'openai' });
    // The parser resolves a relative picture against the file's directory and
    // joins `~/…` under the home directory; both are `node:path`, so the
    // expected string is the platform's spelling, not a POSIX literal.
    expect(parsed.get('gateway')).toEqual({
      kind: 'image',
      path: resolve('/work/agent', 'provider-icons/gateway.png'),
    });
    expect(parsed.get('home')).toEqual({ kind: 'image', path: join('/Users/me', 'icons/home.png') });
    expect(parsed.has('blank')).toBe(false);
    expect(parsed.has('pathlike')).toBe(false);
    expect(parsed.has('object')).toBe(false);
  });
});

describe('syncProviderIconOverrides', () => {
  test('an omp icon name replaces the glyph the item would resolve from its slug', async () => {
    await writeAgentFile('models.yml', 'providerIcons:\n  acme: provider:openai\n');
    const [stamped] = await stampProviderIcons([provider('acme')]);
    expect(stamped.icon).toBe('openai');
    expect(stamped.iconUrl).toBeUndefined();
  });

  test('a picture becomes the provider icon and leaves when the entry is removed', async () => {
    await writeAgentFile('provider-icons/gateway.png', PNG);
    await writeAgentFile('models.yml', 'providerIcons:\n  gateway: provider-icons/gateway.png\n');

    const [stamped] = await stampProviderIcons([provider('gateway')]);
    expect(stamped.iconUrl).toContain('/api/provider-icon?slug=gateway');

    const stored = await syncProviderIconOverrides(await getDb());
    expect(stored.overridden.has('gateway')).toBe(true);

    await writeAgentFile('models.yml', 'providerIcons: {}\n');
    const [after] = await stampProviderIcons([provider('gateway')]);
    expect(after.iconUrl).toBeUndefined();
    // The old row is gone, so the next fetch is from the site rather than a
    // stale user picture.
    const cleared = await syncProviderIconOverrides(await getDb());
    expect(cleared.overridden.size).toBe(0);
  });

  test('a picture that cannot be read falls back instead of serving bytes', async () => {
    await writeAgentFile('models.yml', 'providerIcons:\n  gateway: provider-icons/missing.png\n');
    const [stamped] = await stampProviderIcons([provider('gateway')]);
    expect(stamped.iconUrl).toBeUndefined();
  });

  test('a picture that appears later is picked up on the next paint', async () => {
    // The failure row must not blind the sync: a permission fix can leave the
    // file's mtime unchanged, so only the failed row's marker keeps it retrying.
    await writeAgentFile('models.yml', 'providerIcons:\n  gateway: provider-icons/late.png\n');
    const [before] = await stampProviderIcons([provider('gateway')]);
    expect(before.iconUrl).toBeUndefined();

    await writeAgentFile('provider-icons/late.png', PNG);
    const [after] = await stampProviderIcons([provider('gateway')]);
    expect(after.iconUrl).toContain('/api/provider-icon?slug=gateway');
  });
});
