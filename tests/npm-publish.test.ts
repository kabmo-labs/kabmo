/**
 * The npm publish pair, asserted against stubs.
 *
 * `verify-npm-publish.sh` exists because npm finalizes a publish MINUTES after
 * it answers 202 — bun prints "being processed" and exits 0 — so a release job
 * that stops at the upload's exit code reports success for a version nobody can
 * install. Measured: v0.70.0 was reported `+ @kabmo-labs/kabmo@0.70.0` while the
 * registry answered 404 for it 40 minutes later.
 *
 * `publish-npm.sh` exists for the other half of the same behaviour: npm holds
 * every new public version for an automated review, so a re-run of the same
 * version is refused with `409 … Cannot publish over previously staged version`
 * (npm/cli#9889). That refusal means "npm already has it, wait", and a job that
 * returned it would fail the very re-run the wait exists for.
 *
 * Neither branch is reachable against the real registry on demand, hence the
 * stubs: `NPM_REGISTRY` for the verification script's registry, and a fake
 * `bun` on `PATH` for the wrapper's upload.
 */
import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = join(import.meta.dir, '..');
const SCRIPT = join(ROOT, '.github/scripts/verify-npm-publish.sh');
const PUBLISH = join(ROOT, '.github/scripts/publish-npm.sh');

/**
 * The suite runs on the Windows runner too (`gates.yml`), where the script is
 * driven through Git Bash. This guards a runner without it rather than an
 * expected skip, the same way `publish-github-packages.test.ts` does.
 */
const hasBash = Boolean(Bun.which('bash'));

interface Stub {
  server: Bun.Server<unknown>;
  paths: string[];
  /** How many probes answer 404 before the version appears; Infinity = never. */
  missing: number;
  probes: number;
}

function startRegistry(missing: number): Stub {
  const stub: Stub = {
    server: Bun.serve({
      port: 0,
      fetch(request) {
        const url = new URL(request.url);
        stub.paths.push(url.pathname);
        stub.probes += 1;
        if (stub.probes <= stub.missing) {
          return new Response('{"error":"not found"}', { status: 404 });
        }
        return Response.json({ name: '@kabmo-labs/probe', version: '1.2.3' });
      },
    }),
    paths: [],
    missing,
    probes: 0,
  };
  return stub;
}

async function run(stub: Stub, args: string[]): Promise<{ code: number; output: string }> {
  const child = Bun.spawn({
    cmd: ['bash', SCRIPT, ...args],
    cwd: ROOT,
    env: { ...process.env, NPM_REGISTRY: `http://127.0.0.1:${stub.server.port}` },
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { code, output: `${out}${err}` };
}

describe.skipIf(!hasBash)('verify-npm-publish.sh', () => {
  const stubs: Stub[] = [];
    afterAll(() => {
    for (const stub of stubs) stub.server.stop(true);
  });

  test('--check exits 0 for a version the registry already has, without waiting', async () => {
    const stub = startRegistry(0);
    stubs.push(stub);
    const result = await run(stub, ['--check', '@kabmo-labs/probe', '1.2.3']);
    expect(result.code).toBe(0);
    // The scoped name must reach the version endpoint in its encoded form
    // (`@scope%2Fname`), or the registry answers 404 for a package that exists.
    expect(stub.paths[0].toLowerCase()).toBe('/@kabmo-labs%2fprobe/1.2.3');
  });

  test('--check exits 1 for a version that is not there', async () => {
    const stub = startRegistry(Number.POSITIVE_INFINITY);
    stubs.push(stub);
    const result = await run(stub, ['--check', '@kabmo-labs/probe', '1.2.3']);
    expect(result.code).toBe(1);
    expect(stub.probes).toBe(1);
  });

  test('polls until npm finishes processing the upload', async () => {
    // 404 on the first two probes, then the version resolves: the wait is the
    // point, and a single probe would have called a good publish failed.
    const stub = startRegistry(2);
    stubs.push(stub);
    const result = await run(stub, ['@kabmo-labs/probe', '1.2.3', '5', '1']);
    expect(result.code).toBe(0);
    expect(stub.probes).toBe(3);
    expect(result.output).toContain('is installable');
  });

  test('fails the run when the version never resolves', async () => {
    const stub = startRegistry(Number.POSITIVE_INFINITY);
    stubs.push(stub);
    const result = await run(stub, ['@kabmo-labs/probe', '1.2.3', '2', '0']);
    expect(result.code).toBe(1);
    expect(stub.probes).toBe(2);
    expect(result.output).toContain('did not resolve');
    expect(result.output).toContain('@kabmo-labs/probe@1.2.3');
  });
});

/**
 * Runs `publish-npm.sh` with a fake `bun` first on PATH that prints `output`
 * and exits with `status` — the wrapper only ever sees a publish's exit code and
 * its message, so that is all the test needs to supply.
 */
async function runPublish(output: string, status: number): Promise<{ code: number; output: string }> {
  const bin = mkdtempSync(join(tmpdir(), 'kabmo-fake-bun-'));
  writeFileSync(join(bin, 'bun'), `#!/usr/bin/env bash\nprintf '%s\\n' "$FAKE_OUTPUT" >&2\nexit "$FAKE_STATUS"\n`, {
    mode: 0o755,
  });
  try {
    const child = Bun.spawn({
      cmd: ['bash', PUBLISH],
      cwd: ROOT,
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH ?? ''}`,
        FAKE_OUTPUT: output,
        FAKE_STATUS: String(status),
      },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const [out, err, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    return { code, output: `${out}${err}` };
  } finally {
    rmSync(bin, { recursive: true, force: true });
  }
}

describe.skipIf(!hasBash)('publish-npm.sh', () => {
  test("turns npm's in-review 409 into a wait", async () => {
    const result = await runPublish(
      '409 Conflict: https://registry.npmjs.org/@kabmo-labs%2fkabmo\n - Cannot publish over previously staged version "1.2.3".',
      1,
    );
    expect(result.code).toBe(0);
    expect(result.output).toContain('already holds this version for review');
  });

  test('returns every other upload failure unchanged', async () => {
    const result = await runPublish('403 Forbidden: no permission to publish', 1);
    expect(result.code).toBe(1);
    expect(result.output).toContain('403 Forbidden');
  });
});
