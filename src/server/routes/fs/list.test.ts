/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `/api/fs/list` is the flat file index the composer's `@` picker and quick-open
 * search. Its walk is the only thing that decides which files exist for them, so
 * the skip list is a budget guarantee: a dependency tree must not spend the
 * 3000-file cap on itself.
 */

import { afterEach, describe, expect, test } from 'bun:test';
import { testPosix } from '@/test-support/platform';
import fs from 'fs';
import path from 'path';
import { listFiles } from '@/server/routes/fs/list';

const DIR = path.join(process.cwd(), 'tmp-fs-list');

afterEach(() => {
  fs.rmSync(DIR, { recursive: true, force: true });
});

function write(relPath: string, content = 'x') {
  const full = path.join(DIR, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

async function list() {
  const url = new URL('http://localhost/api/fs/list');
  url.searchParams.set('root', DIR);
  const res = await listFiles({ request: new Request(url) } as never);
  return {
    status: res.status,
    body: (await res.json()) as {
      files?: { name: string; path: string }[];
      truncated?: boolean;
      error?: string;
    },
  };
}

describe('GET /api/fs/list', () => {
  test('walks nested files as sorted root-relative paths', async () => {
    write('README.md');
    write('src/app.ts');
    write('src/nested/deep.ts');

    const { status, body } = await list();

    expect(status).toBe(200);
    expect(body.files).toEqual([
      { name: 'README.md', path: 'README.md' },
      { name: 'app.ts', path: 'src/app.ts' },
      { name: 'deep.ts', path: 'src/nested/deep.ts' },
    ]);
    expect(body.truncated).toBe(false);
  });

  test('skips hidden entries and dependency/build directories', async () => {
    write('keep.ts');
    write('.env');
    write('.github/workflow.yml');
    write('node_modules/dep/index.js');
    write('dist/bundle.js');
    write('build/out.js');
    write('.next/cache.js');
    write('.cache/x.js');
    write('coverage/lcov.info');

    const { body } = await list();

    expect(body.files).toEqual([{ name: 'keep.ts', path: 'keep.ts' }]);
  });

  testPosix('skips symlinks so the walk cannot cycle', async () => {
    write('real/file.ts');
    fs.symlinkSync(path.join(DIR, 'real'), path.join(DIR, 'link'));
    fs.symlinkSync(path.join(DIR, 'real/file.ts'), path.join(DIR, 'file-link.ts'));

    const { body } = await list();

    expect(body.files).toEqual([{ name: 'file.ts', path: 'real/file.ts' }]);
  });
});
