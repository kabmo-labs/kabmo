/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Codex's subscription quota, per saved `CODEX_HOME`.
 *
 * `$CODEX_HOME/auth.json` holds the ChatGPT OAuth token and account id, and
 * `GET /backend-api/wham/usage` is the endpoint the Codex CLI itself polls for
 * `/status`. It is an internal endpoint: every failure is reported per account,
 * never turned into 0%, and no token is refreshed here.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { isRecord } from '@kabmo-labs/kabmo-guards';
import { num, usdWindow } from '@/server/lib/usage/window';
import type { UsageLimitWindow, UsageWindowStatus } from '@/shared/types';
import type { AccountQuotaResult } from '@/server/lib/usage/accounts/types';

const USAGE_URL = 'https://chatgpt.com/backend-api/wham/usage';
const REQUEST_TIMEOUT_MS = 10_000;

export interface CodexCredential {
  accessToken: string;
  accountId?: string;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** The account id lives in the JWT claim when the flat field is absent. */
function jwtAccountId(token: unknown): string | undefined {
  const raw = text(token);
  const parts = raw?.split('.');
  if (!parts || parts.length < 2) return undefined;
  try {
    const payload: unknown = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const auth = isRecord(payload) && isRecord(payload['https://api.openai.com/auth'])
      ? payload['https://api.openai.com/auth']
      : null;
    return text(auth?.chatgpt_account_id);
  } catch {
    return undefined;
  }
}

/** The OAuth part of `auth.json`; an API-key-only file returns null. */
export function parseCodexCredential(raw: unknown): CodexCredential | null {
  if (!isRecord(raw)) return null;
  const tokens = isRecord(raw.tokens) ? raw.tokens : null;
  const accessToken =
    text(tokens?.access_token) ??
    text(tokens?.accessToken) ??
    text(raw.access_token) ??
    text(raw.accessToken);
  if (!accessToken) return null;
  const accountId =
    text(tokens?.account_id) ??
    text(tokens?.accountId) ??
    text(raw.account_id) ??
    jwtAccountId(tokens?.id_token ?? tokens?.idToken);
  return { accessToken, ...(accountId ? { accountId } : {}) };
}

export async function readCodexCredential(home: string): Promise<CodexCredential | null> {
  const raw = await readFile(join(home, 'auth.json'), 'utf8').catch(() => null);
  if (!raw) return null;
  try {
    return parseCodexCredential(JSON.parse(raw));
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

function windowOf(
  id: string,
  label: string,
  raw: unknown,
  options: { allowed?: boolean } = {},
): UsageLimitWindow | null {
  if (!isRecord(raw)) return null;
  const usedPercent = num(raw.used_percent);
  if (usedPercent === undefined) return null;
  const seconds = num(raw.limit_window_seconds);
  const bucket = seconds === 18_000
    ? { id: '5h', label: '5-hour window', windowLabel: '5h' }
    : seconds === 604_800
      ? { id: '7d', label: 'Weekly window', windowLabel: '7d' }
      : seconds !== undefined
        ? { id: `${seconds}s`, label: `${Math.round(seconds / 3600)}h window`, windowLabel: `${seconds}s` }
        : { id: 'window', label: 'Rate limit' };
  const usedFraction = usedPercent / 100;
  // `reset_at` is seconds in this API; `reset_after_seconds` is a relative fallback.
  const absolute = num(raw.reset_at);
  const relative = num(raw.reset_after_seconds);
  const resetsAt = absolute !== undefined
    ? (absolute > 1e12 ? absolute : absolute * 1000)
    : relative !== undefined ? Date.now() + relative * 1000 : undefined;
  return {
    id: `${id}:${bucket.id}`,
    label: label || bucket.label,
    ...(bucket.windowLabel ? { windowLabel: bucket.windowLabel } : {}),
    used: usedPercent,
    limit: 100,
    remaining: Math.max(0, 100 - usedPercent),
    usedFraction,
    unit: 'percent',
    status: options.allowed === false ? 'exhausted' : statusOf(usedFraction),
    ...(resetsAt !== undefined ? { resetsAt } : {}),
    ...(options.allowed === false ? { notes: ['This account is blocked by the provider.'] } : {}),
  };
}

function money(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return undefined;
  const match = /-?\d+(?:\.\d+)?/.exec(value.replaceAll(',', ''));
  return match ? Number(match[0]) : undefined;
}

/**
 * `wham/usage` → quota windows. The main rate limit can have one or two windows
 * (plans differ), and `additional_rate_limits` are separate model/feature caps.
 * Window type is derived from `limit_window_seconds`, never from the slot name.
 */
export function codexUsageWindows(payload: unknown, providerId = 'openai-codex'): UsageLimitWindow[] {
  if (!isRecord(payload)) return [];
  const windows: UsageLimitWindow[] = [];
  const rateLimit = isRecord(payload.rate_limit) ? payload.rate_limit : null;
  const allowed = rateLimit?.allowed === false ? false : undefined;
  if (rateLimit) {
    const primary = windowOf(`${providerId}:primary`, '', rateLimit.primary_window, { allowed });
    const secondary = windowOf(`${providerId}:secondary`, '', rateLimit.secondary_window, { allowed });
    if (primary) windows.push(primary);
    if (secondary) windows.push(secondary);
  }

  const additional = Array.isArray(payload.additional_rate_limits) ? payload.additional_rate_limits : [];
  for (const entry of additional) {
    if (!isRecord(entry)) continue;
    const id = text(entry.id) ?? 'additional';
    const title = text(entry.title) ?? id;
    const scope = `${providerId}:${id}`;
    const primary = windowOf(`${scope}:primary`, title, entry.primary_window, { allowed });
    const secondary = windowOf(`${scope}:secondary`, title, entry.secondary_window, { allowed });
    if (primary) windows.push(primary);
    if (secondary) windows.push(secondary);
  }

  const review = isRecord(payload.code_review_rate_limit) ? payload.code_review_rate_limit : null;
  if (review) {
    const primary = windowOf(`${providerId}:code-review:primary`, 'Code review', review.primary_window, { allowed });
    if (primary) windows.push(primary);
  }

  const credits = isRecord(payload.credits) ? payload.credits : null;
  const balance = money(credits?.balance);
  if (balance !== undefined && credits?.has_credits !== false) {
    windows.push(usdWindow({ id: `${providerId}:credits`, label: 'Credits', remaining: balance }));
  }
  return windows;
}

async function fetchCodexWindows(credential: CodexCredential): Promise<AccountQuotaResult> {
  let response: Response;
  try {
    response = await fetch(USAGE_URL, {
      headers: {
        Authorization: `Bearer ${credential.accessToken}`,
        ...(credential.accountId ? { 'ChatGPT-Account-Id': credential.accountId } : {}),
        originator: 'Codex Desktop',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    return { limits: [], error: error instanceof Error ? error.message : 'Codex usage request failed.' };
  }
  if (response.status === 401 || response.status === 403) {
    return { limits: [], error: "Codex rejected this account's login. Run `codex login` in its home to renew it." };
  }
  if (response.status === 429) {
    return { limits: [], error: 'Codex rate-limited the usage request; try again shortly.' };
  }
  if (!response.ok) {
    return { limits: [], error: `Codex usage request failed (HTTP ${response.status}).` };
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { limits: [], error: 'Codex returned an unreadable usage response.' };
  }
  const limits = codexUsageWindows(payload);
  if (limits.length === 0) {
    return { limits: [], error: 'Codex answered but reported no rate-limit windows for this account.' };
  }
  return { limits };
}

/** Read one saved Codex account's quota. Never throws for an account-side miss. */
export async function readCodexAccountQuota(
  home: string,
  options: { authKind?: string } = {},
): Promise<AccountQuotaResult> {
  const credential = await readCodexCredential(home);
  if (!credential) {
    return {
      limits: [],
      error: options.authKind === 'api-key'
        ? 'This account uses an API key; Codex subscription quota needs a ChatGPT OAuth login.'
        : 'No Codex OAuth login in this account home yet. Run its sign-in command.',
    };
  }
  return fetchCodexWindows(credential);
}
