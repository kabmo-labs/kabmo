/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Tailscale CLI, driven through a stand-in.
 *
 * The real daemon cannot be scripted: `serve` needs HTTPS enabled for the tailnet
 * and a signed-in node, so the happy path is unreachable on a machine that has
 * neither. A fake binary that answers the same JSON is what makes the parsing,
 * the URL derivation and the stop path testable at all — and those are the parts
 * that break silently, because a wrong field name reads as "not running" rather
 * than as an error.
 */

import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveOrigin, startServe, stopServe, tailscaleNode } from '@/server/lib/connect/tailscale.server';

// The stand-in is a `#!/bin/sh` script, so this suite is POSIX-only: Windows
// cannot execute it, and every case would then fail on the spawn instead of on
// the parsing it exists to measure. The Linux gate covers the behaviour.
const posixOnly = process.platform !== 'win32';

const dirs: string[] = [];

function fakeTailscale(script: string, log?: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kabmo-ts-'));
  dirs.push(dir);
  const file = path.join(dir, 'tailscale');
  const trailer = log ? `echo "$@" >> ${JSON.stringify(log)}\n` : '';
  fs.writeFileSync(file, `#!/bin/sh\n${script}\n${trailer}`);
  fs.chmodSync(file, 0o755);
  return file;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const RUNNING = `cat <<'JSON'
{"BackendState":"Running","Self":{"DNSName":"node.tailnet.ts.net.","TailscaleIPs":["100.1.2.3","fd7a::1"]}}
JSON`;

describe('tailscaleNode', () => {
  test.skipIf(!posixOnly)('derives the https origin from the MagicDNS name', async () => {
    const binary = fakeTailscale(RUNNING);
    const node = await tailscaleNode(binary);
    expect(node?.url).toBe('https://node.tailnet.ts.net');
    expect(node?.addresses).toEqual(['100.1.2.3', 'fd7a::1']);
    expect(node?.backendState).toBe('Running');
  });

  test.skipIf(!posixOnly)('answers null when the daemon does not answer', async () => {
    const binary = fakeTailscale('exit 1');
    expect(await tailscaleNode(binary)).toBeNull();
  });

  test.skipIf(!posixOnly)('answers null for output that is not JSON', async () => {
    const binary = fakeTailscale('echo "not json"');
    expect(await tailscaleNode(binary)).toBeNull();
  });

  test.skipIf(!posixOnly)('answers the node even when the server has no TERM', async () => {
    const binary = fakeTailscale(
      `if [ -z "$TERM" ]; then echo "The Tailscale GUI failed to start: Cannot run Tailscale GUI. Another instance is already running."; exit 0; fi\n${RUNNING}`,
    );
    const previous = Bun.env.TERM;
    delete Bun.env.TERM;
    try {
      const node = await tailscaleNode(binary);
      expect(node?.url).toBe('https://node.tailnet.ts.net');
    } finally {
      if (previous === undefined) delete Bun.env.TERM;
      else Bun.env.TERM = previous;
    }
  });

  test.skipIf(!posixOnly)('reports a node that is not signed in', async () => {
    const binary = fakeTailscale(`echo '{"BackendState":"NeedsLogin","Self":{}}'`);
    const node = await tailscaleNode(binary);
    expect(node?.backendState).toBe('NeedsLogin');
    expect(node?.url).toBeNull();
  });
});

describe('serveOrigin', () => {
  test.skipIf(!posixOnly)('reads the portless origin for a share on 443', async () => {
    const binary = fakeTailscale(
      `echo '{"Web":{"node.tailnet.ts.net":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3000"}}}}}'`,
    );
    expect(await serveOrigin(binary, 3000)).toEqual({
      url: 'https://node.tailnet.ts.net',
      port: 443,
    });
  });

  test.skipIf(!posixOnly)('keeps the external port of an alternate share', async () => {
    const binary = fakeTailscale(
      `echo '{"Web":{"node.tailnet.ts.net:8443":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3001"}}}}}'`,
    );
    expect(await serveOrigin(binary, 3001)).toEqual({
      url: 'https://node.tailnet.ts.net:8443',
      port: 8443,
    });
  });

  test.skipIf(!posixOnly)('a share for another app is not this server', async () => {
    const binary = fakeTailscale(
      `echo '{"Web":{"node.tailnet.ts.net":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:8888"}}}}}'`,
    );
    expect(await serveOrigin(binary, 3001)).toBeNull();
  });

  test.skipIf(!posixOnly)('ignores a foreign 443 and keeps our alternate share', async () => {
    const binary = fakeTailscale(
      `echo '{"Web":{"node.tailnet.ts.net":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:8888"}}},"node.tailnet.ts.net:8443":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3001"}}}}}'`,
    );
    expect((await serveOrigin(binary, 3001))?.url).toBe('https://node.tailnet.ts.net:8443');
  });

  test.skipIf(!posixOnly)('a TCP-only entry cannot be verified as ours', async () => {
    // The portless TCP key names the listener, not the proxy target; claiming it
    // as up is what put a foreign vhost in the pairing QR.
    const binary = fakeTailscale(`echo '{"TCP":{"443":{"HTTPS":true}}}'`);
    expect(await serveOrigin(binary, 3000)).toBeNull();
  });

  test.skipIf(!posixOnly)('reads an empty config as down', async () => {
    const binary = fakeTailscale(`echo '{}'`);
    expect(await serveOrigin(binary, 3000)).toBeNull();
  });

  test.skipIf(!posixOnly)('reads a failing command as down', async () => {
    const binary = fakeTailscale('exit 1');
    expect(await serveOrigin(binary, 3000)).toBeNull();
  });
});

describe('startServe / stopServe', () => {
  test.skipIf(!posixOnly)('a successful share reports no reason', async () => {
    const binary = fakeTailscale('exit 0');
    expect(await startServe(binary, 3000)).toEqual({ ok: true, reason: null });
  });

  test.skipIf(!posixOnly)('a refusal carries the CLI sentence', async () => {
    const binary = fakeTailscale('echo "HTTPS is not enabled for this tailnet" >&2; exit 1');
    const outcome = await startServe(binary, 3000);
    expect(outcome.ok).toBe(false);
    expect(outcome.reason).toContain('HTTPS is not enabled');
  });

  test.skipIf(!posixOnly)('a busy 443 falls back to an alternate HTTPS port', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kabmo-ts-'));
    dirs.push(dir);
    const log = path.join(dir, 'argv');
    const binary = fakeTailscale(
      `case "$*" in *--https=443*) echo "listen tcp4 100.1.2.3:443: bind: address already in use" >&2; exit 1;; esac`,
      log,
    );
    expect(await startServe(binary, 3000)).toEqual({ ok: true, reason: null });
    const argv = fs.readFileSync(log, 'utf8');
    expect(argv).toContain('--https=8443');
    expect(argv).not.toContain('--https=443');
  });

  test.skipIf(!posixOnly)('all alternate ports busy names them', async () => {
    const binary = fakeTailscale('echo "bind: address already in use" >&2; exit 1');
    const outcome = await startServe(binary, 3000);
    expect(outcome.ok).toBe(false);
    expect(outcome.reason).toContain('Ports 443, 8443, 10000 are all in use');
  });

  test.skipIf(!posixOnly)('a silent timeout names the likely cause instead of the timeout', async () => {
    // The real CLI blocks when HTTPS is off, and "timed out" alone tells the user
    // nothing they can act on.
    const binary = fakeTailscale('sleep 30');
    const outcome = await startServe(binary, 3000);
    expect(outcome.ok).toBe(false);
    expect(outcome.reason).toContain('HTTPS may be disabled');
  }, 30_000);

  test.skipIf(!posixOnly)('stopping a share that is not there still succeeds', async () => {
    const binary = fakeTailscale('exit 0');
    expect(await stopServe(binary, 3000)).toEqual({ ok: true, reason: null });
  });

  test.skipIf(!posixOnly)('stopping turns off the port that was actually published', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kabmo-ts-'));
    dirs.push(dir);
    const log = path.join(dir, 'argv');
    const binary = fakeTailscale(
      `case "$*" in "serve status --json") echo '{"Web":{"node.tailnet.ts.net:8443":{"Handlers":{"/":{"Proxy":"http://127.0.0.1:3000"}}}}}';; esac`,
      log,
    );
    expect(await stopServe(binary, 3000)).toEqual({ ok: true, reason: null });
    expect(fs.readFileSync(log, 'utf8')).toContain('serve --yes --https=8443 off');
  });
});
