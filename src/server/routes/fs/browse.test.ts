/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `/api/fs/browse` — the directory listing behind the folder pickers.
 *
 * The listing has two callers with different needs: New Workspace filters dot
 * entries and the noisy `node_modules`/`Library` folders, while the repo scope
 * picker must reach a `.wiki`/`.omp` folder the reader already knows is there.
 * `includeHidden=1` is that opt-in, and it is asserted here because the filter
 * lives in this handler rather than in either caller.
 */

import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'fs';
import path from 'path';
import { browseDirectories } from '@/server/routes/fs/read';
import { canTestPermissions } from '@/test-support/platform';

const DIR = path.join(process.cwd(), 'tmp-browse-route');

function seed(): void {
  for (const name of ['visible', '.hidden', 'node_modules', 'Library']) {
    fs.mkdirSync(path.join(DIR, name), { recursive: true });
  }
  fs.writeFileSync(path.join(DIR, 'note.txt'), 'not a folder');
}

async function browse(params: Record<string, string>) {
  const url = new URL('http://localhost/api/fs/browse');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const res = await browseDirectories({ request: new Request(url) } as never);
  return {
    status: res.status,
    body: (await res.json()) as { directories?: { name: string }[]; error?: string; code?: string },
  };
}

afterEach(() => {
  fs.rmSync(DIR, { recursive: true, force: true });
});

describe('fs browse filter', () => {
  test('default hides dot entries, node_modules and Library', async () => {
    seed();

    const { status, body } = await browse({ path: DIR });

    expect(status).toBe(200);
    expect(body.directories?.map((entry) => entry.name)).toEqual(['visible']);
  });

  test('includeHidden lists them, still returning directories only', async () => {
    seed();

    const { status, body } = await browse({ path: DIR, includeHidden: '1' });

    expect(status).toBe(200);
    expect(body.directories?.map((entry) => entry.name).sort()).toEqual(
      ['.hidden', 'Library', 'node_modules', 'visible'].sort(),
    );
  });

  test.skipIf(!canTestPermissions)('reports an unreadable directory as permission denied', async () => {
    const locked = path.join(DIR, 'locked');
    fs.mkdirSync(locked, { recursive: true });
    fs.chmodSync(locked, 0o000);
    try {
      const { status, body } = await browse({ path: locked });

      expect(status).toBe(403);
      expect(body.code).toBe('permission_denied');
      expect(body.error).toBe(`Permission denied: ${locked}`);
    } finally {
      fs.chmodSync(locked, 0o755);
    }
  });
});
