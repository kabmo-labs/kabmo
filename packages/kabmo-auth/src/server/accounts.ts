/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Sign-in accounts, cached for the synchronous auth gate.
 *
 * The root account's password never lives here: it comes from `--ui-password`
 * for the running process, exactly as before. A member account stores an
 * argon2id hash and a deterministic credential key, so restarting the server
 * keeps its sessions and a reset invalidates only that account's cookies.
 *
 * The cache is on `globalThis` for the same reason the database handle is:
 * `bun --hot` re-evaluates this module while the gate that reads it lives on.
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';
import { getDb } from '@kabmo-labs/kabmo-db/lifecycle';
import { deriveCredentialKey, hashPassword } from './config';
import type { AccountListItem, AccountRole, AccountSummary } from '../account';

export const ROOT_ACCOUNT_ID = 'root';
export const ROOT_DEFAULT_NAME = 'Owner';
export const MIN_ACCOUNT_NAME_LENGTH = 1;
export const MAX_ACCOUNT_NAME_LENGTH = 40;

export interface AccountRecord {
  id: string;
  name: string;
  role: AccountRole;
  passwordHash: string | null;
  credentialKey: string | null;
  sessionEpoch: number;
  createdAt: string | null;
}

interface AccountRow {
  id: string;
  name: string;
  role: string;
  password_hash: string | null;
  credential_key: string | null;
  session_epoch: number;
  created_at: string | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __kabmoAccountCache: Map<string, AccountRecord> | undefined;
}

const ROOT_FALLBACK: AccountRecord = {
  id: ROOT_ACCOUNT_ID,
  name: ROOT_DEFAULT_NAME,
  role: 'root',
  passwordHash: null,
  credentialKey: null,
  sessionEpoch: 0,
  createdAt: null,
};

function cache(): Map<string, AccountRecord> | undefined {
  return globalThis.__kabmoAccountCache;
}

function toRecord(row: AccountRow): AccountRecord {
  return {
    id: row.id,
    name: row.name,
    role: row.role === 'root' ? 'root' : 'member',
    passwordHash: row.password_hash,
    credentialKey: row.credential_key,
    sessionEpoch: Number.isFinite(row.session_epoch) ? row.session_epoch : 0,
    createdAt: row.created_at,
  };
}

/** Create the table and seed the one account `--ui-password` signs in as. */
export async function ensureAccountsSchema(db: DbClient): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('root', 'member')),
      password_hash TEXT,
      credential_key TEXT,
      session_epoch INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await db.run(
    `INSERT INTO accounts (id, name, role)
     VALUES (?, ?, 'root')
     ON CONFLICT(id) DO NOTHING`,
    [ROOT_ACCOUNT_ID, ROOT_DEFAULT_NAME],
  );
}

/** Load every account into the gate's cache. Call once, before the listener. */
export async function initAccounts(): Promise<void> {
  try {
    const db = await getDb();
    const rows = await db.all<AccountRow>('SELECT * FROM accounts');
    globalThis.__kabmoAccountCache = new Map(rows.map((row) => [row.id, toRecord(row)]));
  } catch {
    // A database without the table leaves only the root fallback; login and
    // workspace access still work for the root account.
    globalThis.__kabmoAccountCache = new Map([[ROOT_ACCOUNT_ID, { ...ROOT_FALLBACK }]]);
  }
}

/** Re-read after a write. The route calls this before answering. */
export async function reloadAccounts(): Promise<void> {
  await initAccounts();
}

/** One account by id. Root is always present even before the first load. */
export function getAccount(id: string): AccountRecord | undefined {
  const found = cache()?.get(id);
  if (found) return found;
  return id === ROOT_ACCOUNT_ID ? { ...ROOT_FALLBACK } : undefined;
}

/** The root account's display name. */
export function rootAccount(): AccountRecord {
  return getAccount(ROOT_ACCOUNT_ID) ?? { ...ROOT_FALLBACK };
}

/** How many accounts the login picker can offer. */
export function accountCount(): number {
  const size = cache()?.size ?? 0;
  return Math.max(1, size);
}

/** The public identity fields, without any credential. */
export function publicAccounts(): AccountSummary[] {
  const rows = [...(cache()?.values() ?? [ROOT_FALLBACK])];
  return rows
    .sort((left, right) => {
      if (left.role !== right.role) return left.role === 'root' ? -1 : 1;
      return left.name.localeCompare(right.name);
    })
    .map(({ id, name, role }) => ({ id, name, role }));
}

/** Settings rows, with the workspace counts the page draws. */
export async function listAccountItems(): Promise<AccountListItem[]> {
  const db = await getDb();
  const rows = await db.all<AccountRow & { owned_workspaces: number; shared_workspaces: number }>(`
    SELECT a.*,
      (SELECT COUNT(*) FROM workspace_folders f WHERE f.owner_account_id = a.id) AS owned_workspaces,
      (SELECT COUNT(*) FROM workspace_folder_shares s WHERE s.account_id = a.id) AS shared_workspaces
    FROM accounts a
    ORDER BY CASE WHEN a.role = 'root' THEN 0 ELSE 1 END, lower(a.name) ASC
  `);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    role: row.role === 'root' ? 'root' : 'member',
    createdAt: row.created_at,
    ownedWorkspaces: Number(row.owned_workspaces) || 0,
    sharedWorkspaces: Number(row.shared_workspaces) || 0,
  }));
}

export type AccountWriteResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? { value?: T } : { value: T }))
  | { ok: false; code: string; error: string };

function normalizeName(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function validateName(name: string): { ok: true } | { ok: false; code: string; error: string } {
  if (name.length < MIN_ACCOUNT_NAME_LENGTH) {
    return { ok: false, code: 'name_required', error: 'An account needs a name' };
  }
  if (name.length > MAX_ACCOUNT_NAME_LENGTH) {
    return { ok: false, code: 'name_too_long', error: `Names are at most ${MAX_ACCOUNT_NAME_LENGTH} characters` };
  }
  if (/[\u0000-\u001f\u007f]/.test(name)) {
    return { ok: false, code: 'invalid_name', error: 'The name contains a control character' };
  }
  return { ok: true };
}

async function nameTaken(db: DbClient, name: string, exceptId?: string): Promise<boolean> {
  const row = await db.get<{ id: string }>(
    'SELECT id FROM accounts WHERE lower(name) = lower(?) AND id != ?',
    [name, exceptId ?? ''],
  );
  return Boolean(row);
}

export async function createAccount(input: {
  name: unknown;
  password: unknown;
  sessionSecret: string;
  minPasswordLength: number;
}): Promise<AccountWriteResult<AccountListItem>> {
  const name = normalizeName(input.name);
  const checked = validateName(name);
  if (!checked.ok) return checked;
  if (typeof input.password !== 'string' || input.password.length < input.minPasswordLength) {
    return {
      ok: false,
      code: 'password_too_short',
      error: `Password must be at least ${input.minPasswordLength} characters`,
    };
  }
  const db = await getDb();
  if (await nameTaken(db, name)) {
    return { ok: false, code: 'duplicate_name', error: `An account named "${name}" already exists` };
  }
  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(input.password);
  const credentialKey = deriveCredentialKey(input.password, input.sessionSecret);
  await db.run(
    `INSERT INTO accounts (id, name, role, password_hash, credential_key)
     VALUES (?, ?, 'member', ?, ?)`,
    [id, name, passwordHash, credentialKey],
  );
  await reloadAccounts();
  return {
    ok: true,
    value: {
      id,
      name,
      role: 'member',
      createdAt: new Date().toISOString(),
      ownedWorkspaces: 0,
      sharedWorkspaces: 0,
    },
  };
}

export async function renameAccount(id: string, rawName: unknown): Promise<AccountWriteResult<AccountSummary>> {
  const account = getAccount(id);
  if (!account) return { ok: false, code: 'not_found', error: 'Account not found' };
  const name = normalizeName(rawName);
  const checked = validateName(name);
  if (!checked.ok) return checked;
  const db = await getDb();
  if (await nameTaken(db, name, id)) {
    return { ok: false, code: 'duplicate_name', error: `An account named "${name}" already exists` };
  }
  await db.run('UPDATE accounts SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [name, id]);
  await reloadAccounts();
  return { ok: true, value: { id, name, role: account.role } };
}

export async function setMemberPassword(id: string, password: string, sessionSecret: string): Promise<boolean> {
  const account = getAccount(id);
  if (!account || account.role === 'root') return false;
  const passwordHash = await hashPassword(password);
  const credentialKey = deriveCredentialKey(password, sessionSecret);
  const db = await getDb();
  await db.run(
    `UPDATE accounts
        SET password_hash = ?, credential_key = ?, session_epoch = session_epoch + 1,
            updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
    [passwordHash, credentialKey, id],
  );
  await reloadAccounts();
  return true;
}

/** Invalidate every cookie minted for one member without changing its password. */
export async function bumpMemberEpoch(id: string): Promise<boolean> {
  const account = getAccount(id);
  if (!account || account.role === 'root') return false;
  const db = await getDb();
  await db.run('UPDATE accounts SET session_epoch = session_epoch + 1 WHERE id = ?', [id]);
  await reloadAccounts();
  return true;
}

export async function deleteAccountRow(id: string): Promise<boolean> {
  if (id === ROOT_ACCOUNT_ID) return false;
  const db = await getDb();
  const result = await db.run('DELETE FROM accounts WHERE id = ?', [id]);
  await db.run('DELETE FROM workspace_folder_shares WHERE account_id = ?', [id]);
  await reloadAccounts();
  return result.changes > 0;
}

/** Test hook: forget the process cache. */
export function resetAccountCacheForTests(): void {
  globalThis.__kabmoAccountCache = undefined;
}
