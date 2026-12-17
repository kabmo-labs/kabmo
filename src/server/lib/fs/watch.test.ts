/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { removeDir } from '@/test-support/remove-dir';
import {
  attachWorkspaceWatch,
  closeAllWorkspaceWatches,
  shouldIgnoreWatchPath,
} from '@/server/lib/fs/watch.server';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kabmo-watch-'));
});

afterEach(() => {
  closeAllWorkspaceWatches();
  removeDir(dir);
});

describe('workspace watcher', () => {
  test('ignores build and git object noise', () => {
    expect(shouldIgnoreWatchPath('node_modules/pkg/index.js')).toBe(true);
    expect(shouldIgnoreWatchPath('.git/objects/ab/cdef')).toBe(true);
    expect(shouldIgnoreWatchPath('.git/HEAD')).toBe(false);
    expect(shouldIgnoreWatchPath('src/app.ts')).toBe(false);
    expect(shouldIgnoreWatchPath('src/app.ts.swp')).toBe(true);
  });

  test('coalesces external writes and stops after unsubscribe', async () => {
    mkdirSync(join(dir, 'src'));
    const seen: Array<{ paths: string[]; collapsed: boolean }> = [];
    const off = attachWorkspaceWatch(dir, (paths, collapsed) => seen.push({ paths, collapsed }));
    // Platform fs.watch registers asynchronously; wait a tick so the test does
    // not race registration rather than testing the debounce itself.
    await Bun.sleep(50);
    writeFileSync(join(dir, 'src', 'a.ts'), 'one');
    await Bun.sleep(500);
    expect(seen.length).toBeGreaterThanOrEqual(1);
    expect(seen.some((entry) => entry.paths.some((file) => file.includes('a.ts')))).toBe(true);

    off();
    seen.length = 0;
    writeFileSync(join(dir, 'src', 'b.ts'), 'two');
    await Bun.sleep(400);
    expect(seen).toEqual([]);
  });

  test('ref-counts two subscribers sharing one scope', () => {
    const offA = attachWorkspaceWatch(dir, () => {});
    const offB = attachWorkspaceWatch(dir, () => {});
    offA();
    writeFileSync(join(dir, 'still.txt'), 'x');
    offB();
  });
});
