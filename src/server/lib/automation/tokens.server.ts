/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Scoped API tokens for CI and scripts.
 *
 * Secrets are shown once and stored as SHA-256 hashes. Authorization is a path
 * -> scope table: a token only reaches the read APIs it names, and a workspace
 * bound is enforced against the request's `root`/`cwd` parameter when present.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { getDb } from '@/server/db.server';

export const API_SCOPES = [
  'sessions:read',
  'changes:read',
  'usage:read',
  'schedules:read',
  'schedules:write',
  'events:read',
] as const;

export type ApiScope = (typeof API_SCOPES)[number];

export interface ApiTokenRecord {
  id: string;
  accountId: string;
  name: string;
  scopes: ApiScope[];
  workspaceScope: string;
  createdAt: number;
  lastUsedAt: number | null;
  expiresAt: number | null;
  revokedAt: number | null;
}

export interface CreatedApiToken {
  token: string;
  record: ApiTokenRecord;
}

interface TokenRow {
  id: string;
  account_id: string;
  name: string;
  token_hash: string;
  scopes: string;
  workspace_scope: string;
  created_at: number;
  last_used_at: number | null;
  expires_at: number | null;
  revoked_at: number | null;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function parseScopes(raw: string): ApiScope[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((scope): scope is ApiScope => API_SCOPES.includes(scope)) : [];
  } catch {
    return [];
  }
}

function toRecord(row: TokenRow): ApiTokenRecord {
  return {
    id: row.id,
    accountId: row.account_id,
    name: row.name,
    scopes: parseScopes(row.scopes),
    workspaceScope: row.workspace_scope,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  };
}

const lastUsedWrites = new Map<string, number>();

export async function createApiToken(
  accountId: string,
  input: { name?: unknown; scopes?: unknown; workspaceScope?: unknown; expiresAt?: unknown },
): Promise<{ ok: true; value: CreatedApiToken } | { ok: false; error: string }> {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) return { ok: false, error: 'name is required' };
  const rawScopes = Array.isArray(input.scopes) ? input.scopes : [];
  const scopes = rawScopes.filter((scope): scope is ApiScope => API_SCOPES.includes(scope as ApiScope));
  if (scopes.length === 0) return { ok: false, error: `At least one scope is required: ${API_SCOPES.join(', ')}` };
  const expiresAt = typeof input.expiresAt === 'number' && Number.isFinite(input.expiresAt) ? input.expiresAt : null;
  if (expiresAt !== null && expiresAt <= Date.now()) return { ok: false, error: 'expiresAt must be in the future' };
  const token = `kabmo_api_${randomBytes(24).toString('hex')}`;
  const id = randomUUID();
  const now = Date.now();
  const workspaceScope = typeof input.workspaceScope === 'string' ? input.workspaceScope.trim() : '';
  const db = await getDb();
  await db.run(
    `INSERT INTO api_tokens (id, account_id, name, token_hash, scopes, workspace_scope, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, accountId, name, hashToken(token), JSON.stringify(scopes), workspaceScope, now, expiresAt],
  );
  return {
    ok: true,
    value: {
      token,
      record: { id, accountId, name, scopes, workspaceScope, createdAt: now, lastUsedAt: null, expiresAt, revokedAt: null },
    },
  };
}

export async function listApiTokens(accountId: string): Promise<ApiTokenRecord[]> {
  const db = await getDb();
  const rows = (await db.all(
    'SELECT id, account_id, name, token_hash, scopes, workspace_scope, created_at, last_used_at, expires_at, revoked_at FROM api_tokens WHERE account_id = ? ORDER BY created_at DESC',
    [accountId],
  )) as TokenRow[];
  return rows.map(toRecord);
}

export async function revokeApiToken(accountId: string, id: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.run('UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND account_id = ? AND revoked_at IS NULL', [Date.now(), id, accountId]);
  return (result.changes ?? 0) > 0;
}

/** Resolve a bearer token to a live token record, or null. */
export async function verifyApiToken(token: string | null | undefined): Promise<ApiTokenRecord | null> {
  if (!token || !token.startsWith('kabmo_api_')) return null;
  const db = await getDb();
  const row = await db.get<TokenRow>(
    'SELECT id, account_id, name, token_hash, scopes, workspace_scope, created_at, last_used_at, expires_at, revoked_at FROM api_tokens WHERE token_hash = ?',
    [hashToken(token)],
  );
  if (!row) return null;
  if (row.revoked_at !== null) return null;
  if (row.expires_at !== null && row.expires_at <= Date.now()) return null;
  const last = lastUsedWrites.get(row.id) ?? 0;
  if (Date.now() - last > 60_000) {
    lastUsedWrites.set(row.id, Date.now());
    await db.run('UPDATE api_tokens SET last_used_at = ? WHERE id = ?', [Date.now(), row.id]).catch(() => {});
  }
  return toRecord(row);
}

/** Scope a path+method combination requires, or null when API tokens may not call it. */
export function requiredScopeForRoute(method: string, pathname: string): ApiScope | null {
  const upper = method.toUpperCase();
  if (pathname.startsWith('/api/sessions/') && pathname.includes('/changes')) return upper === 'GET' ? 'changes:read' : null;
  if (upper === 'GET' && (pathname.startsWith('/api/sessions') || pathname.startsWith('/api/chat') || pathname.startsWith('/api/agent/'))) {
    return 'sessions:read';
  }
  if (upper === 'GET' && (pathname.startsWith('/api/settings/usage') || pathname.startsWith('/api/analytics') || pathname.startsWith('/api/storage'))) {
    return 'usage:read';
  }
  if (pathname.startsWith('/api/schedule')) return upper === 'GET' ? 'schedules:read' : 'schedules:write';
  if (upper === 'GET' && (pathname.startsWith('/api/notifications') || pathname === '/api/events')) return 'events:read';
  return null;
}

function pathMatches(root: string, pattern: string): boolean {
  if (!pattern) return true;
  return root === pattern || root.startsWith(`${pattern.replace(/\/$/, '')}/`);
}

/** Gate one API-token request. Returns undefined to allow, or a refusal response. */
export function authorizeApiToken(token: ApiTokenRecord, request: Request, pathname: string): Response | undefined {
  const scope = requiredScopeForRoute(request.method, pathname);
  if (!scope) {
    return new Response(JSON.stringify({ error: `An API token may not call ${request.method} ${pathname}.` }), {
      status: 403,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  if (!token.scopes.includes(scope)) {
    return new Response(JSON.stringify({ error: `This API token is missing the ${scope} scope.` }), {
      status: 403,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  if (token.workspaceScope) {
    const url = new URL(request.url);
    const requested = url.searchParams.get('root') ?? url.searchParams.get('cwd') ?? '';
    if (requested && !pathMatches(requested, token.workspaceScope)) {
      return new Response(JSON.stringify({ error: 'This API token is bound to a different workspace.' }), {
        status: 403,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
  }
  return undefined;
}
