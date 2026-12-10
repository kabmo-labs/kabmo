/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What the panel remembers between visits, in the browser.
 *
 * Three facts, all per-install and none of them the server's business:
 *
 * - **A mount's session**: the last directory, and when it was visited. A mount
 *   visited inside the window reconnects and lands where the reader left it;
 *   one older than the window starts at the root, which is what stops a stale
 *   tab from opening an SSH connection nobody asked for.
 * - **Which groups are collapsed** — a layout preference, like the rail width.
 * - **A draft**: the text of a remote file that has unsaved edits. Capped,
 *   because localStorage is a few megabytes and a remote file is not.
 *
 * Every read is defensive: storage can be blocked (a privacy mode), full, or
 * hand-edited, and none of those may take the panel down.
 */

export const SESSION_TTL_MS = 600_000;
export const DRAFT_MAX_CHARS = 200_000;

const PREFIX = 'sshfs:';

/** The slice of `Storage` used here, so tests can hand over a map. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface MountSession {
  path: string;
  at: number;
}

function read(storage: StorageLike, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function write(storage: StorageLike, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    // A full or blocked store is a lost convenience, never a failure.
  }
}

function drop(storage: StorageLike, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Same as above.
  }
}

function sessionKey(mount: string): string {
  return `${PREFIX}session:${encodeURIComponent(mount)}`;
}

function draftKey(mount: string, path: string): string {
  return `${PREFIX}draft:${encodeURIComponent(mount)}:${encodeURIComponent(path)}`;
}

const GROUPS_KEY = `${PREFIX}collapsed-groups`;

export function readSession(mount: string, storage: StorageLike = localStorage): MountSession | null {
  const raw = read(storage, sessionKey(mount));
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as { path?: unknown; at?: unknown };
    if (typeof parsed.path !== 'string' || typeof parsed.at !== 'number' || !Number.isFinite(parsed.at)) return null;
    return { path: parsed.path, at: parsed.at };
  } catch {
    return null;
  }
}

export function writeSession(
  mount: string,
  path: string,
  at: number,
  storage: StorageLike = localStorage,
): void {
  write(storage, sessionKey(mount), JSON.stringify({ path, at }));
}

export function clearSession(mount: string, storage: StorageLike = localStorage): void {
  drop(storage, sessionKey(mount));
}

/** Whether a remembered session is fresh enough to reconnect to. */
export function isSessionFresh(session: MountSession | null, now: number): boolean {
  return session !== null && now - session.at >= 0 && now - session.at < SESSION_TTL_MS;
}

export function readCollapsedGroups(storage: StorageLike = localStorage): string[] {
  const raw = read(storage, GROUPS_KEY);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

export function writeCollapsedGroups(groups: readonly string[], storage: StorageLike = localStorage): void {
  write(storage, GROUPS_KEY, JSON.stringify([...groups]));
}

export function readDraft(mount: string, path: string, storage: StorageLike = localStorage): string | null {
  return read(storage, draftKey(mount, path));
}

/** Store a draft, or clear it when the text is empty or over the cap. */
export function writeDraft(
  mount: string,
  path: string,
  content: string,
  storage: StorageLike = localStorage,
): void {
  if (content === '' || content.length > DRAFT_MAX_CHARS) {
    drop(storage, draftKey(mount, path));
    return;
  }
  write(storage, draftKey(mount, path), content);
}

export function clearDraft(mount: string, path: string, storage: StorageLike = localStorage): void {
  drop(storage, draftKey(mount, path));
}
