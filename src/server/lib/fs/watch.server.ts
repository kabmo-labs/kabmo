/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Ref-counted workspace content watcher.
 *
 * `fs.watch` runs only while at least one realtime subscriber is watching the
 * scope. Events are debounced/coalesced and filtered at the edge; a burst above
 * BURST_CAP becomes one collapsed notification instead of hundreds of refreshes.
 * State is anchored on `globalThis` so `bun --hot` does not orphan watchers.
 */
import { lstatSync, readdirSync, watch, type FSWatcher } from 'node:fs';
import path from 'node:path';

const DEBOUNCE_MS = 250;
const BURST_CAP = 200;
const MAX_FALLBACK_DEPTH = 4;
const MAX_WATCHED_DIRS = 48;

interface Entry {
  watchers: FSWatcher[];
  refs: number;
  timer: ReturnType<typeof setTimeout> | null;
  pending: Set<string>;
  collapsed: boolean;
  listeners: Set<(paths: string[], collapsed: boolean) => void>;
}

declare global {
  // eslint-disable-next-line no-var
  var __kabmoWorkspaceWatchers: Map<string, Entry> | undefined;
}

const IgnoredSegments = new Set(['node_modules', '.git/objects', '.turbo', '.cache', '.next', 'dist', '.DS_Store']);

export function shouldIgnoreWatchPath(relative: string): boolean {
  const normalized = relative.split(path.sep).join('/');
  for (const segment of IgnoredSegments) {
    if (normalized === segment || normalized.startsWith(`${segment}/`) || normalized.includes(`/${segment}/`)) return true;
  }
  if (/\.(swp|swx|tmp)$/.test(normalized) || normalized.endsWith('~') || normalized.endsWith('.git/index.lock')) return true;
  return false;
}

function entries(): Map<string, Entry> {
  return (globalThis.__kabmoWorkspaceWatchers ??= new Map());
}

function parseScope(scope: string): { root: string; repo: string } {
  const separator = scope.indexOf('\u0000');
  const root = separator === -1 ? scope : scope.slice(0, separator);
  const repo = separator === -1 ? '.' : scope.slice(separator + 1) || '.';
  return { root, repo };
}

function relativeToBase(scope: string, absolutePath: string): string {
  const { root, repo } = parseScope(scope);
  const base = repo === '.' ? root : path.join(root, repo);
  const relative = path.relative(base, absolutePath);
  return relative.startsWith('..') ? '' : relative;
}

function arm(entry: Entry): void {
  if (entry.timer !== null) clearTimeout(entry.timer);
  entry.timer = setTimeout(() => {
    entry.timer = null;
    const paths = [...entry.pending];
    const collapsed = entry.collapsed || paths.length > BURST_CAP;
    entry.pending.clear();
    entry.collapsed = false;
    if (paths.length === 0) return;
    for (const listener of entry.listeners) listener(collapsed ? [] : paths, collapsed);
  }, DEBOUNCE_MS);
  entry.timer.unref?.();
}

function watchOne(scope: string, entry: Entry, dir: string): void {
  try {
    const watcher = watch(dir, { recursive: false }, (_event, filename) => {
      if (!filename) {
        entry.pending.add('');
        arm(entry);
        return;
      }
      const absolute = path.join(dir, String(filename));
      const relative = relativeToBase(scope, absolute);
      if (relative && shouldIgnoreWatchPath(relative)) return;
      if (relative.startsWith('.git/objects')) return;
      entry.pending.add(absolute);
      if (entry.pending.size > BURST_CAP) entry.collapsed = true;
      arm(entry);
    });
    watcher.on('error', () => {});
    entry.watchers.push(watcher);
  } catch {
    // Directory vanished or permission denied; a later attach retries.
  }
}

function watchTree(scope: string, entry: Entry, base: string): void {
  let rootWatcher: FSWatcher | null = null;
  try {
    rootWatcher = watch(base, { recursive: true }, (_event, filename) => {
      const name = filename ? String(filename) : '';
      if (name && shouldIgnoreWatchPath(name)) return;
      entry.pending.add(name);
      if (entry.pending.size > BURST_CAP) entry.collapsed = true;
      arm(entry);
    });
    rootWatcher.on('error', () => {});
    entry.watchers.push(rootWatcher);
    return;
  } catch {
    if (rootWatcher) {
      try { rootWatcher.close(); } catch { /* already closed */ }
    }
  }
  // Non-recursive fallback, bounded depth (Windows/Linux/network filesystems).
  const queue: Array<{ dir: string; depth: number }> = [{ dir: base, depth: 0 }];
  while (queue.length > 0 && entry.watchers.length < MAX_WATCHED_DIRS) {
    const current = queue.shift() as { dir: string; depth: number };
    watchOne(scope, entry, current.dir);
    if (current.depth >= MAX_FALLBACK_DEPTH) continue;
    try {
      for (const name of readdirSync(current.dir)) {
        if (IgnoredSegments.has(name) || name === '.git') continue;
        const full = path.join(current.dir, name);
        try {
          const stat = lstatSync(full);
          if (stat.isSymbolicLink()) continue;
          if (stat.isDirectory()) queue.push({ dir: full, depth: current.depth + 1 });
        } catch {
          // Entry disappeared during walk.
        }
      }
    } catch {
      // Unreadable directory.
    }
  }
}

/** Subscribe to content changes for one workspace scope. Returns the unsubscribe. */
export function attachWorkspaceWatch(
  scope: string,
  listener: (paths: string[], collapsed: boolean) => void,
): () => void {
  const { root, repo } = parseScope(scope);
  if (!root || !path.isAbsolute(root)) return () => {};
  const base = repo === '.' ? root : path.join(root, repo);
  try {
    if (!lstatSync(base).isDirectory()) return () => {};
  } catch {
    return () => {};
  }
  const map = entries();
  let entry = map.get(scope);
  if (!entry) {
    entry = { watchers: [], refs: 0, timer: null, pending: new Set(), collapsed: false, listeners: new Set() };
    map.set(scope, entry);
    watchTree(scope, entry, base);
  }
  entry.refs += 1;
  entry.listeners.add(listener);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    entry.listeners.delete(listener);
    entry.refs -= 1;
    if (entry.refs > 0) return;
    if (entry.timer !== null) clearTimeout(entry.timer);
    for (const watcher of entry.watchers) {
      try { watcher.close(); } catch { /* already closed */ }
    }
    map.delete(scope);
  };
}

/** Close every watcher (shutdown and tests). */
export function closeAllWorkspaceWatches(): void {
  for (const entry of entries().values()) {
    if (entry.timer !== null) clearTimeout(entry.timer);
    for (const watcher of entry.watchers) {
      try { watcher.close(); } catch { /* already closed */ }
    }
  }
  entries().clear();
}
