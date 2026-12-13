/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Claude Code's subscription quota, per saved CLI account.
 *
 * Each saved account is its own `CLAUDE_CONFIG_DIR`, so the credential belongs
 * to that directory: on Linux/Windows it is `<home>/.credentials.json`, on
 * macOS the login Keychain item is scoped to
 * `Claude Code-credentials-<sha256(home)[:8]>` (measured; see
 * `docs/milestones/M27-saved-multi-account-research.md`). The usage endpoint is
 * the same undocumented one Claude Code's `/usage` uses.
 *
 * Read-only on purpose: this module never refreshes or writes a token. An
 * expired login is reported as a sentence that names the account's own sign-in
 * command, because a refresh would race Claude Code's own rotation.
 */

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { isRecord } from '@kabmo-labs/kabmo-guards';
import { num } from '@/server/lib/usage/window';
import type { UsageLimitWindow, UsageWindowStatus } from '@/shared/types';
import type { AccountQuotaResult } from '@/server/lib/usage/accounts/types';

const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage';
const OAUTH_BETA = 'oauth-2025-04-20';
const REQUEST_TIMEOUT_MS = 10_000;
const KEYCHAIN_SERVICE = 'Claude Code-credentials';

export interface ClaudeCredential {
  accessToken: string;
  /** Epoch ms. Older builds wrote seconds; both are normalised here. */
  expiresAt?: number;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Epoch seconds used by older builds, milliseconds by current ones. */
function normaliseClock(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  return value < 1e12 ? value * 1000 : value;
}

/** The OAuth block of a credentials blob, or null when this is API-key mode. */
export function parseClaudeCredential(raw: unknown): ClaudeCredential | null {
  if (!isRecord(raw)) return null;
  const oauth = isRecord(raw.claudeAiOauth) ? raw.claudeAiOauth : null;
  const accessToken = text(oauth?.accessToken) ?? text(oauth?.access_token);
  if (!accessToken) return null;
  const expiresAt = normaliseClock(num(oauth?.expiresAt) ?? num(oauth?.expires_at));
  return { accessToken, ...(expiresAt !== undefined ? { expiresAt } : {}) };
}

/** The macOS Keychain item Claude Code writes for one config directory. */
export function claudeKeychainService(home: string): string {
  const hash = createHash('sha256').update(home.normalize('NFC')).digest('hex').slice(0, 8);
  return `${KEYCHAIN_SERVICE}-${hash}`;
}

/** Read one Keychain item without touching Claude Code's files. */
async function readKeychain(service: string): Promise<string | null> {
  try {
    const result = Bun.spawnSync(
      ['security', 'find-generic-password', '-s', service, '-w'],
      { stdout: 'pipe', stderr: 'pipe' },
    );
    if (result.exitCode !== 0) return null;
    const value = result.stdout.toString().trim();
    return value.length > 0 ? value : null;
  } catch {
    // no-excuse-ok: catch — a missing keychain tool is "no credential", not a crash
    return null;
  }
}

export interface ClaudeCredentialOptions {
  platform?: NodeJS.Platform;
  /** Test seam: a fake Keychain read. */
  readKeychain?: (service: string) => Promise<string | null>;
}

/** The saved account's OAuth credential, or null when it holds only an API key. */
export async function readClaudeCredential(
  home: string,
  options: ClaudeCredentialOptions = {},
): Promise<ClaudeCredential | null> {
  if ((options.platform ?? process.platform) === 'darwin') {
    const raw = await (options.readKeychain ?? readKeychain)(claudeKeychainService(home));
    const parsed = raw ? parseClaudeCredential(parseJson(raw)) : null;
    if (parsed) return parsed;
  }
  const file = await readFile(join(home, '.credentials.json'), 'utf8').catch(() => null);
  return file ? parseClaudeCredential(parseJson(file)) : null;
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function statusOf(usedFraction: number | undefined): UsageWindowStatus {
  if (usedFraction === undefined) return 'unknown';
  if (usedFraction >= 1) return 'exhausted';
  if (usedFraction >= 0.9) return 'warning';
  return 'ok';
}

interface ClaudeBucket {
  utilization?: number;
  resets_at?: string;
}

function bucketWindow(
  id: string,
  label: string,
  windowLabel: string,
  raw: unknown,
): UsageLimitWindow | null {
  if (!isRecord(raw)) return null;
  const bucket = raw as ClaudeBucket;
  const utilization = num(bucket.utilization);
  if (utilization === undefined) return null;
  const usedFraction = utilization / 100;
  const resetsAt = typeof bucket.resets_at === 'string' ? Date.parse(bucket.resets_at) : Number.NaN;
  return {
    id,
    label,
    windowLabel,
    usedFraction,
    used: utilization,
    limit: 100,
    remaining: Math.max(0, 100 - utilization),
    unit: 'percent',
    status: statusOf(usedFraction),
    ...(Number.isFinite(resetsAt) ? { resetsAt } : {}),
  };
}

/**
 * `GET /api/oauth/usage` → quota windows. Any bucket may be null on a plan that
 * does not have it, and `extra_usage` is the optional pay-as-you-go pool.
 */
export function claudeUsageWindows(payload: unknown, providerId = 'anthropic'): UsageLimitWindow[] {
  if (!isRecord(payload)) return [];
  const windows: UsageLimitWindow[] = [];
  const buckets: Array<[string, string, string]> = [
    ['five_hour', '5-hour window', '5h'],
    ['seven_day', 'Weekly window', '7d'],
    ['seven_day_opus', 'Weekly window (Opus)', '7d'],
    ['seven_day_sonnet', 'Weekly window (Sonnet)', '7d'],
  ];
  for (const [key, label, windowLabel] of buckets) {
    const window = bucketWindow(`${providerId}:${key}`, label, windowLabel, payload[key]);
    if (window) windows.push(window);
  }

  const extra = isRecord(payload.extra_usage) ? payload.extra_usage : null;
  if (extra && extra.is_enabled === true) {
    const limit = num(extra.monthly_limit);
    const used = num(extra.used_credits);
    const utilization = num(extra.utilization);
    if (limit !== undefined || used !== undefined) {
      const usedFraction = utilization !== undefined
        ? utilization / 100
        : limit && used !== undefined ? used / limit : undefined;
      windows.push({
        id: `${providerId}:extra`,
        label: 'Extra usage',
        unit: 'usd',
        status: statusOf(usedFraction),
        ...(used !== undefined ? { used } : {}),
        ...(limit !== undefined ? { limit } : {}),
        ...(limit !== undefined && used !== undefined ? { remaining: Math.max(0, limit - used) } : {}),
        ...(usedFraction !== undefined ? { usedFraction } : {}),
      });
    }
  }
  return windows;
}

async function fetchClaudeWindows(credential: ClaudeCredential): Promise<AccountQuotaResult> {
  let response: Response;
  try {
    response = await fetch(USAGE_URL, {
      headers: {
        Authorization: `Bearer ${credential.accessToken}`,
        'anthropic-beta': OAUTH_BETA,
        Accept: 'application/json',
        'User-Agent': 'kabmo/1.0',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    return { limits: [], error: error instanceof Error ? error.message : 'Claude usage request failed.' };
  }
  if (response.status === 401 || response.status === 403) {
    return { limits: [], error: "Claude rejected this account's login. Run its sign-in command to renew it." };
  }
  if (response.status === 429) {
    return { limits: [], error: 'Claude rate-limited the usage request; try again shortly.' };
  }
  if (!response.ok) {
    return { limits: [], error: `Claude usage request failed (HTTP ${response.status}).` };
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { limits: [], error: 'Claude returned an unreadable usage response.' };
  }
  const limits = claudeUsageWindows(payload);
  if (limits.length === 0) {
    return { limits: [], error: 'Claude answered but reported no quota windows for this account.' };
  }
  return { limits };
}

/** Read one saved Claude account's quota. Never throws for an account-side miss. */
export async function readClaudeAccountQuota(
  home: string,
  options: { authKind?: string } & ClaudeCredentialOptions = {},
): Promise<AccountQuotaResult> {
  const credential = await readClaudeCredential(home, options);
  if (!credential) {
    return {
      limits: [],
      error: options.authKind === 'api-key'
        ? 'This account uses an API key; subscription quota needs a Claude OAuth login.'
        : "No Claude OAuth login in this account home yet. Run its sign-in command.",
    };
  }
  if (credential.expiresAt !== undefined && credential.expiresAt <= Date.now()) {
    return {
      limits: [],
      error: 'The Claude login has expired. Run this account’s sign-in command to renew it.',
    };
  }
  return fetchClaudeWindows(credential);
}
