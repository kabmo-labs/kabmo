/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Settings → Secrets: omp's encrypted named secret store (`@s:name`).
 *
 * The value is written to the CLI's stdin (`--stdin`), never to argv or a log:
 * `omp secrets add name value` is deliberately refused upstream, and a process
 * list is world-readable. Names are validated here so a leading dash can never
 * become a flag.
 *
 * List output is the CLI's one stable contract: a `storage:` line, then
 * `id<TAB>ISO-timestamp` rows.
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs, LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { resolveOmpBin } from '@kabmo-labs/kabmo-omp/cli';
import { isMockMode } from '@kabmo-labs/kabmo-runtime-flags';

const SECRET_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const CLI_TIMEOUT_MS = 20_000;

interface SecretRow {
  name: string;
  updatedAt: string | null;
}

interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

async function runSecrets(args: string[], stdinValue?: string): Promise<CliResult> {
  const bin = resolveOmpBin();
  if (!bin) throw new Error('The omp binary could not be found.');
  const proc = Bun.spawn([bin, 'secrets', ...args], {
    stdin: stdinValue === undefined ? 'ignore' : 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const timer = setTimeout(() => proc.kill(), CLI_TIMEOUT_MS);
  try {
    if (stdinValue !== undefined && proc.stdin) {
      proc.stdin.write(stdinValue);
      proc.stdin.end();
    }
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    return { exitCode, stdout, stderr };
  } finally {
    clearTimeout(timer);
  }
}

export function parseList(stdout: string): { storage: string; secrets: SecretRow[] } {
  const lines = stdout.split('\n').map((line) => line.trimEnd());
  const storage = lines[0]?.startsWith('storage:') ? lines[0].slice('storage:'.length).trim() : '';
  const secrets: SecretRow[] = [];
  for (const line of lines.slice(storage ? 1 : 0)) {
    if (!line) continue;
    const [name, updatedAt] = line.split('\t');
    if (!name) continue;
    secrets.push({ name, updatedAt: updatedAt ?? null });
  }
  return { storage, secrets };
}

export async function getSecrets({}: LoaderFunctionArgs) {
  if (isMockMode()) return json({ storage: '', secrets: [], isMock: true });
  try {
    const result = await runSecrets(['list']);
    if (result.exitCode !== 0) {
      return json({ error: result.stderr.trim() || `omp secrets exited with ${result.exitCode}` }, { status: 500 });
    }
    return json(parseList(result.stdout));
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Could not read secrets' }, { status: 500 });
  }
}

export async function mutateSecrets({ request }: ActionFunctionArgs) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, { status: 405 });
  if (isMockMode()) return json({ error: 'Secret management is unavailable in mock mode' }, { status: 400 });

  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const action = typeof body?.action === 'string' ? body.action : '';
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!SECRET_NAME_RE.test(name)) {
    return json({ error: 'Use a name of letters, digits, dots, dashes or underscores.' }, { status: 400 });
  }

  try {
    if (action === 'add') {
      const value = typeof body?.value === 'string' ? body.value : '';
      if (!value) return json({ error: 'A secret value cannot be empty.' }, { status: 400 });
      const result = await runSecrets(['add', name, '--stdin'], value);
      if (result.exitCode !== 0) {
        return json({ error: result.stderr.trim() || `omp secrets exited with ${result.exitCode}` }, { status: 400 });
      }
      return json({ ok: true });
    }
    if (action === 'remove') {
      const result = await runSecrets(['rm', name]);
      if (result.exitCode !== 0) {
        return json({ error: result.stderr.trim() || `omp secrets exited with ${result.exitCode}` }, { status: 400 });
      }
      return json({ ok: true });
    }
    if (action === 'rename') {
      const newName = typeof body?.newName === 'string' ? body.newName.trim() : '';
      if (!SECRET_NAME_RE.test(newName)) {
        return json({ error: 'Use a valid new name.' }, { status: 400 });
      }
      const result = await runSecrets(['rename', name, newName]);
      if (result.exitCode !== 0) {
        return json({ error: result.stderr.trim() || `omp secrets exited with ${result.exitCode}` }, { status: 400 });
      }
      return json({ ok: true });
    }
    return json({ error: 'Unknown secret action' }, { status: 400 });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Secret operation failed' }, { status: 500 });
  }
}