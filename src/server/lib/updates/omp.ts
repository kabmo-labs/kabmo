/**
 * oh-my-pi (`omp`) update check + apply.
 *
 * The check reads npm — `@oh-my-pi/pi-coding-agent`, the package `omp update`
 * itself resolves against — for the newest version, and `omp --version` for the
 * one installed. omp's own `update --check` is deliberately NOT used to learn the
 * status: it prints its findings, and parsing another program's prose for "a
 * version exists" broke on every channel change (`Switching to stable …`,
 * `Forcing reinstall of …`) while answering nothing when it failed. Asking the
 * same registry for the same package, then comparing locally, reports exactly
 * what a user's `bun add -g` would install.
 *
 * `apply` still runs `omp update`, because the install mechanics — binary
 * download, launcher retirement, verification — are omp's own.
 */

import { delimiter, dirname, resolve } from 'node:path';

import { invalidateOmpCliCache, resolveOmpBin } from '@kabmo-labs/kabmo-omp/cli';
import { childEnv } from '@kabmo-labs/kabmo-fs/child-env';
import { fetchNpmLatest, OMP_PACKAGE } from '@/server/lib/updates/npm';
import { pumpStream } from '@/server/lib/updates/install-steps';
import { isNewer } from '@kabmo-labs/kabmo-harness/update-job/semver';
import { withToolchainPath } from '@kabmo-labs/kabmo-sdk';
import type { UpdateTargetInfo } from '@kabmo-labs/kabmo-app-contracts/updates';

/**
 * The environment an omp child gets.
 *
 * `omp update` resolves the install it is about to replace with
 * `which('omp')`, not with `process.execPath`. A launchd/GUI start hands the
 * server only `/usr/bin:/bin:/usr/sbin:/sbin`, so the absolute `bin` Kabmo
 * spawned could not be found again by name — measured after a reboot as
 * "Update failed: Could not resolve omp binary path in PATH" from the About
 * modal, while the same update worked from a terminal (whose PATH has
 * `~/.bun/bin`).
 *
 * The toolchain directories repair the inherited PATH; the binary's OWN
 * directory is then put first so `which('omp')` picks this install even when
 * another copy is also reachable. `childEnv` keeps the host credential out.
 */
function ompChildEnv(bin: string): Record<string, string | undefined> {
  const env = withToolchainPath(childEnv({ PAGER: 'cat', FORCE_COLOR: '0' }), process.platform);
  const self = dirname(resolve(bin));
  const rest = (env.PATH ?? '').split(delimiter).filter((entry) => entry.length > 0 && entry !== self);
  env.PATH = [self, ...rest].join(delimiter);
  return env;
}

/** Runs a command, capturing stdout/stderr separately. Non-zero exits keep the captured output. */
async function runCapture(bin: string, args: string[], timeoutMs: number, maxBuffer: number): Promise<{ stdout: string; stderr: string; exitCode: number | null }> {
  const proc = Bun.spawn({
    cmd: [bin, ...args],
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
    timeout: timeoutMs,
    maxBuffer,
    env: ompChildEnv(bin),
  });
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  const exitCode = await proc.exited;
  return { stdout, stderr, exitCode };
}

function combined(stdout?: string, stderr?: string): string {
  return [stdout ?? '', stderr ?? ''].join('\n');
}

/** `omp/18.6.0` → `18.6.0`. The binary names itself, so no config file is read. */
function parseOmpVersion(output: string): string | null {
  return output.match(/^omp\/(\S+)/m)?.[1] ?? null;
}

export interface OmpInstalledVersion {
  /** Whether an `omp` binary was found at all. */
  installed: boolean;
  /** The version the binary names itself, or null when it could not be read. */
  current: string | null;
  error: string | null;
}

/**
 * The version `omp --version` reports, split out of the update check because
 * the About modal's "What's new in Oh-My-Pi" needs only this half: the notes
 * belong to the running binary, and reading npm again would answer a different
 * question (what is published, not what is installed).
 */
export async function readOmpInstalledVersion(): Promise<OmpInstalledVersion> {
  const bin = resolveOmpBin();
  if (!bin) return { installed: false, current: null, error: 'omp binary not found' };

  try {
    const { stdout, stderr, exitCode } = await runCapture(bin, ['--version'], 30000, 1024 * 1024);
    const current = parseOmpVersion(combined(stdout, stderr));
    if (current) return { installed: true, current, error: null };
    const error =
      exitCode !== 0
        ? `omp --version exited with code ${exitCode}`
        : 'Could not determine the installed omp version';
    return { installed: true, current: null, error };
  } catch (err) {
    return {
      installed: true,
      current: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function checkOmpUpdate(): Promise<UpdateTargetInfo> {
  const probe = await readOmpInstalledVersion();
  if (!probe.installed) {
    return {
      current: null,
      latest: null,
      updateAvailable: false,
      installed: false,
      error: probe.error,
    };
  }

  const current = probe.current;
  const latest = await fetchNpmLatest(OMP_PACKAGE);
  // With no version on disk there is nothing to compare, and "an update exists"
  // would be a claim about a copy that could not be read.
  const updateAvailable = Boolean(current && latest && isNewer(latest, current));

  let error: string | null = probe.error;
  if (!current) error = probe.error ?? 'Could not determine the installed omp version';
  else if (!latest) error = 'Could not read the latest oh-my-pi version from npm';

  return { current, latest, updateAvailable, installed: true, error };
}

export interface OmpUpdateHooks {
  /** Receives command output as it arrives (the console streams it). */
  onLine?: (chunk: string) => void;
}

/** `omp update` result. `updated` is what the caller needs to decide whether to
 *  recycle anything: "already up to date" is a success that must not bounce a
 *  single process, and the two are the same exit code. */
export interface OmpUpdateOutcome {
  output: string;
  updated: boolean;
}

export async function applyOmpUpdate(hooks: OmpUpdateHooks = {}): Promise<OmpUpdateOutcome> {
  const bin = resolveOmpBin();
  if (!bin) throw new Error('omp binary not found');

  const proc = Bun.spawn({
    cmd: [bin, 'update'],
    stdout: 'pipe',
    stderr: 'pipe',
    timeout: 300_000,
    maxBuffer: 1024 * 1024 * 4,
    env: ompChildEnv(bin),
  });

  // Streamed, not buffered: `omp update` prints its stages as it goes, and the
  // console draws them. A `new Response(proc.stdout).text()` here would hold
  // every byte until the process exits — the spinner-blind behavior this path
  // exists to remove. `maxBuffer` still bounds each stream, so a runaway child
  // is capped exactly as it was under the buffered read.
  let exitCode: number | null = null;
  let stdout = '';
  let stderr = '';
  try {
    [stdout, stderr] = await Promise.all([
      pumpStream(proc.stdout, hooks.onLine),
      pumpStream(proc.stderr, hooks.onLine),
    ]);
    exitCode = await proc.exited;
  } finally {
    // The next request must re-probe the binary: `omp update` can replace its
    // own launcher, and a cached path may no longer exist.
    invalidateOmpCliCache();
  }

  if (exitCode !== 0) {
    throw new Error(combined(stdout, stderr).trim() || `omp update exited with code ${exitCode}`);
  }
  const output = combined(stdout, stderr).trim();
  // The up-to-date case is a SUCCESS with the same exit code, and it is the one
  // where nothing on disk moved — so nothing may be recycled either. The phrase
  // is the same one `checkOmpUpdate` matches to decide `updateAvailable: false`.
  return { output, updated: !/already up to date/i.test(output) };
}
