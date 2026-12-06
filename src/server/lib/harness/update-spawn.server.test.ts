/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The environment the detached update worker is spawned with.
 *
 * The failure this pins is the one a reboot exposed: the server launched by
 * launchd has only `/usr/bin:/bin:/usr/sbin:/sbin`, the worker inherited it,
 * and every step that runs a tool by name — `npm`, `claude update`, `opencode
 * upgrade` — answered `Executable not found in $PATH`. The worker process is
 * real here because the PATH it hands its own child is the fact under test.
 */

import { afterEach, beforeEach, expect } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnUpdateWorker } from '@/server/lib/harness/update-spawn.server';
import { getHarnessUpdateStatusPath } from '@kabmo-labs/kabmo-paths/paths';
import { readUpdateJob } from '@kabmo-labs/kabmo-harness/lease/update-job-store';
import { testPosix } from '@/test-support/platform';
import type { HarnessUpdateJob } from '@kabmo-labs/kabmo-harness/update-job/types';

let dir = '';
const realDataDir = Bun.env.KABMO_DATA_DIR;
const realPath = Bun.env.PATH;
const realProbe = Bun.env.FAKE_HARNESS_UPDATE_PROBE;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kabmo-update-spawn-'));
  Bun.env.KABMO_DATA_DIR = dir;
});

afterEach(() => {
  if (realDataDir === undefined) delete Bun.env.KABMO_DATA_DIR;
  else Bun.env.KABMO_DATA_DIR = realDataDir;
  if (realPath === undefined) delete Bun.env.PATH;
  else Bun.env.PATH = realPath;
  if (realProbe === undefined) delete Bun.env.FAKE_HARNESS_UPDATE_PROBE;
  else Bun.env.FAKE_HARNESS_UPDATE_PROBE = realProbe;
  rmSync(dir, { recursive: true, force: true });
});

function probeJob(): HarnessUpdateJob {
  const script = `require('node:fs').writeFileSync(process.env.FAKE_HARNESS_UPDATE_PROBE, process.env.PATH ?? '')`;
  return {
    harness: 'claude',
    label: 'claude',
    startedAt: Date.now(),
    finishedAt: null,
    queuedAt: null,
    pid: null,
    steps: [{ part: 'probe', command: '<bun> -e <script>', argv: [process.execPath, '-e', script], state: 'pending', code: null }],
    output: '',
    ok: null,
    message: null,
    applied: false,
    repointed: null,
  };
}

/**
 * The worker is a separate process: the record it writes is the completion
 * signal. Polled rather than watched because a watcher that registers after the
 * first write — or a platform whose `fs.watch` drops the event — leaves this
 * suite at its timeout instead of failing on the record; the poll also proves
 * the finished record exists on disk rather than that an event fired. Real time
 * is unavoidable here: the signal is a DETACHED OS process writing a file, not
 * an in-process promise, so fake timers cannot advance it.
 */
async function waitForFinish(statusPath: string): Promise<HarnessUpdateJob | null> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    const record = await readUpdateJob(statusPath);
    if (record?.finishedAt) return record;
    if (Date.now() >= deadline) return null;
    await Bun.sleep(50);
  }
}

testPosix('the detached worker gets the repaired toolchain PATH', async () => {
  const probe = join(dir, 'path.txt');
  Bun.env.FAKE_HARNESS_UPDATE_PROBE = probe;
  // What a login-entry launch actually inherits.
  Bun.env.PATH = '/usr/bin:/bin';
  const statusPath = getHarnessUpdateStatusPath('claude');

  const finished = waitForFinish(statusPath);
  await spawnUpdateWorker(probeJob());

  expect((await finished)?.ok).toBe(true);
  const path = readFileSync(probe, 'utf8');
  expect(path.split(':')).toContain('/opt/homebrew/bin');
  expect(path.split(':')).toContain(`${Bun.env.HOME}/.bun/bin`);
}, 20_000);
