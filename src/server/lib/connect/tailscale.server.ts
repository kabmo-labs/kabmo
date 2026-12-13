/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Tailscale Serve, driven through the CLI the user already has.
 *
 * Serve is the preferred route for a reason that is not speed: it terminates TLS
 * on THIS machine with a certificate the platform already trusts, so every shell
 * accepts it without pinning, and the origin becomes a secure context — which is
 * what brings back `getUserMedia` (dictation), `navigator.clipboard.readText`,
 * `serviceWorker` and `crypto.subtle`. On the same network it is still a direct
 * WireGuard peer connection, so it costs a fraction of a millisecond over the
 * LAN address it replaces.
 *
 * Two facts about the CLI shape everything here:
 *
 * - `tailscale serve` proxies only to `http://127.0.0.1`, so Kabmo does NOT need
 *   `--lan` for this route. The listener stays on loopback.
 * - The macOS App Store and Standalone variants ship the CLI inside the app
 *   bundle rather than on PATH, so a `Bun.which` miss is not "not installed".
 */

import os from 'os';
import { isRecord } from '@kabmo-labs/kabmo-guards';
import { run, which, type RunResult } from '@/server/lib/connect/run.server';

/** Where the macOS app variants keep the CLI when it is not on PATH. */
const MACOS_APP_CLI = '/Applications/Tailscale.app/Contents/MacOS/Tailscale';

/** The portless HTTPS port; an origin on it omits the port. */
const TAILSCALE_HTTPS_PORT = 443;

/**
 * The external HTTPS ports tried in order.
 *
 * 443 is the portless default, but another daemon (nginx bound to the tailnet
 * IP, for instance) can own it. Tailscale still terminates TLS on its own
 * alternates, and the pair only works when the advertised origin names the port
 * that actually answered.
 */
const SERVE_PORTS = [TAILSCALE_HTTPS_PORT, 8443, 10000] as const;

export interface TailscalePresence {
  /** Absolute path to the CLI, or null when it cannot be found. */
  binary: string | null;
  /** Why it is absent, in one sentence, when it is. */
  reason: string | null;
}

export interface TailscaleNode {
  /** `https://<node>.<tailnet>.ts.net`, or null when the node has no name yet. */
  url: string | null;
  /** The node's own tailnet addresses, IPv4 first. */
  addresses: string[];
  /** `Running`, `Stopped`, `NeedsLogin`, … as the daemon reports it. */
  backendState: string;
}

/** Locate the CLI, including the macOS app bundle. */
export function findTailscale(): TailscalePresence {
  const onPath = which('tailscale');
  if (onPath) return { binary: onPath, reason: null };
  if (process.platform === 'darwin') {
    try {
      if (Bun.file(MACOS_APP_CLI).size > 0) return { binary: MACOS_APP_CLI, reason: null };
    } catch {
      // Not installed as an app either.
    }
  }
  return {
    binary: null,
    reason: 'The tailscale command was not found. Install Tailscale, or add its CLI to PATH.',
  };
}

interface StatusJson {
  BackendState?: unknown;
  Self?: {
    DNSName?: unknown;
    TailscaleIPs?: unknown;
  };
}

/**
 * The node's own identity, or null when the daemon cannot answer.
 *
 * `status --json` blocks against a stopped daemon, which is why the spawn has a
 * timeout: a settings page must render "not running" rather than hang.
 */
export async function tailscaleNode(binary: string): Promise<TailscaleNode | null> {
  const result = await run([binary, 'status', '--json'], { timeoutMs: 4_000 });
  if (!result.ok) return null;
  let parsed: StatusJson;
  try {
    parsed = JSON.parse(result.stdout) as StatusJson;
  } catch {
    return null;
  }

  const dnsName = typeof parsed.Self?.DNSName === 'string' ? parsed.Self.DNSName.replace(/\.$/, '') : '';
  const addresses = Array.isArray(parsed.Self?.TailscaleIPs)
    ? parsed.Self.TailscaleIPs.filter((value): value is string => typeof value === 'string')
    : [];
  return {
    url: dnsName ? `https://${dnsName}` : null,
    addresses,
    backendState: typeof parsed.BackendState === 'string' ? parsed.BackendState : 'Unknown',
  };
}

export interface ServeShare {
  /** `https://<node>` on 443, `https://<node>:<port>` otherwise. */
  url: string;
  /** The external HTTPS port Serve answers on. */
  port: number;
}

/** The loopback port a Serve handler proxies to, or null for any other target. */
function proxyPort(proxy: unknown): number | null {
  if (typeof proxy !== 'string') return null;
  let target: URL;
  try {
    target = new URL(proxy);
  } catch {
    return null;
  }
  if (target.protocol !== 'http:') return null;
  const host = target.hostname.replace(/^\[|\]$/g, '');
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1') return null;
  return Number(target.port) || 80;
}

/** `host:port` from a `serve status` Web key; a missing port means 443. */
function webKey(key: string): { host: string; port: number } | null {
  try {
    const url = new URL(`https://${key}`);
    const host = url.hostname.replace(/\.$/, '');
    if (!host) return null;
    return { host, port: Number(url.port) || TAILSCALE_HTTPS_PORT };
  } catch {
    return null;
  }
}

/**
 * The share that proxies THIS server, read from `tailscale serve status`.
 *
 * Counting any `TCP`/`Web` key as "up" made a share for another app advertise a
 * portless origin that landed on whatever owned 443, and the phone failed
 * certificate validation on it. Matching the root handler's Proxy target is
 * what makes the answer "this origin reaches Kabmo"; the key carries the
 * external port, so a share on 8443 is advertised as `https://<node>:8443`
 * rather than silently losing the port.
 */
export async function serveOrigin(binary: string, port: number): Promise<ServeShare | null> {
  const result = await run([binary, 'serve', 'status', '--json'], { timeoutMs: 4_000 });
  if (!result.ok) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || !isRecord(parsed.Web)) return null;

  const matches: ServeShare[] = [];
  for (const [key, entry] of Object.entries(parsed.Web)) {
    if (!isRecord(entry) || !isRecord(entry.Handlers)) continue;
    const parsedKey = webKey(key);
    if (!parsedKey) continue;
    for (const [path, handler] of Object.entries(entry.Handlers)) {
      if (path !== '/' && path !== '') continue;
      if (!isRecord(handler) || proxyPort(handler.Proxy) !== port) continue;
      matches.push({
        url: parsedKey.port === TAILSCALE_HTTPS_PORT
          ? `https://${parsedKey.host}`
          : `https://${parsedKey.host}:${parsedKey.port}`,
        port: parsedKey.port,
      });
      break;
    }
  }
  // One server can be shared on more than one port; the portless origin is the
  // one a phone should get when both exist.
  return matches.sort((left, right) => left.port - right.port)[0] ?? null;
}

/**
 * Share `port` on the tailnet.
 *
 * `--bg` is what makes it survive a reboot and a `tailscale down`/`up`; without
 * it the share dies with the process that started it, which for a server that
 * restarts on update would mean the phone loses its route silently.
 */
function refusalText(result: RunResult): string {
  const detail = (result.stderr || result.stdout || result.error || '').trim();
  return detail
    ? `Tailscale refused: ${detail.split('\n')[0]}`
    : 'Tailscale refused to share this port. HTTPS may be disabled for the tailnet.';
}

/** Whether the refusal says another listener owns the port. */
function portBusy(result: RunResult): boolean {
  return /address already in use|bind: address/i.test(
    `${result.stderr}\n${result.stdout}\n${result.error ?? ''}`,
  );
}

export async function startServe(binary: string, port: number): Promise<{ ok: boolean; reason: string | null }> {
  const busy: number[] = [];
  let reason: string | null = null;
  for (const httpsPort of SERVE_PORTS) {
    const result = await run(
      [binary, 'serve', '--bg', '--yes', `--https=${httpsPort}`, `http://127.0.0.1:${port}`],
      { timeoutMs: 15_000 },
    );
    if (result.ok) return { ok: true, reason: null };
    if (result.error?.startsWith('timed out')) {
      return {
        ok: false,
        reason:
          'Tailscale did not answer within 15 seconds. HTTPS may be disabled for this tailnet — enable it in the Tailscale admin console, then try again.',
      };
    }
    reason = refusalText(result);
    if (!portBusy(result)) break;
    busy.push(httpsPort);
  }
  return {
    ok: false,
    reason: busy.length > 1
      ? `${reason} Ports ${busy.join(', ')} are all in use; stop the service using one of them, then try again.`
      : reason,
  };
}

/**
 * Stop sharing the HTTPS port.
 *
 * `off` for the port we turned on, never `reset`: reset would also remove every
 * other share the user configured by hand, which is not ours to remove.
 */
export async function stopServe(binary: string, port: number): Promise<{ ok: boolean; reason: string | null }> {
  // Stop the port Serve is actually using for this server: a share started while
  // 443 was taken lives on an alternate, and `off --https=443` would leave it on.
  const share = await serveOrigin(binary, port);
  const httpsPort = share?.port ?? TAILSCALE_HTTPS_PORT;
  const result = await run(
    [binary, 'serve', '--yes', `--https=${httpsPort}`, 'off'],
    { timeoutMs: 10_000 },
  );
  if (result.ok) return { ok: true, reason: null };
  const detail = (result.stderr || result.stdout || result.error || '').trim();
  return { ok: false, reason: detail ? detail.split('\n')[0] : 'Tailscale did not stop the share.' };
}

/** The machine's display name, used as the server label in a pairing payload. */
export function machineLabel(): string {
  try {
    return os.hostname().replace(/\.local$/, '') || 'Kabmo';
  } catch {
    return 'Kabmo';
  }
}
