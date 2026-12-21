/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which inline file references a chat message wrote actually name a file.
 *
 * The detector (`inline-file.ts`) accepts anything that LOOKS like a path, and
 * the agent does not always write one that resolves: a partial name, a path
 * from another checkout, a file it never created. Marking all of them made the
 * chip a promise the click could not keep — the tab opened empty and the editor
 * said the file was missing.
 *
 * So the marker is gated on this hook. A reference WITH a directory is a
 * workspace-relative location, which `/api/fs/exists` stats exactly. A BARE
 * name has no location, so it is resolved through the quick-open index the
 * click itself uses (`chooseFileTarget`): an exact entry, or a basename match,
 * is a file that can be opened; nothing is not.
 *
 * Only a POSITIVE answer marks a chip. A failed probe, an absent workspace and
 * an unreadable index all leave it plain text — an inert chip is honest, a
 * clickable one that opens a missing tab is the bug this exists to prevent.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { loadQuickOpenIndex } from '@/client/hooks/editor/quick-open';
import { pluginContext, subscribePluginContext } from '@/client/lib/plugins/context';
import { chooseFileTarget } from '@/shared/lib/fs/open-reference';
import type { InlineFileReference } from '@/shared/lib/markdown/inline-file';

/** Probes for the same scope and path share one request. */
const inFlightProbes = new Map<string, Promise<boolean>>();

/**
 * A settled verdict is reused for this long, so ten messages that mention the
 * same file cost one `stat`, not ten. Short on purpose: a file created after a
 * stale "missing" must become clickable soon.
 */
const VERDICT_REUSE_MS = 5_000;

interface CachedVerdict {
  settledAt: number;
  exists: boolean;
}

const verdictCache = new Map<string, CachedVerdict>();

/**
 * Whether `path` names a file under `root`.
 *
 * The route is the same one `useMissingFiles` asks, so "a chip is clickable"
 * and "a tab is not missing" cannot disagree about what exists. A refusal is
 * NOT an answer: only an explicit `exists: true` verifies.
 */
export function probeInlineFileExists(root: string, path: string, fresh = false): Promise<boolean> {
  const key = `${root}\u0000${path}`;
  const cached = verdictCache.get(key);
  if (!fresh && cached && Date.now() - cached.settledAt < VERDICT_REUSE_MS) {
    return Promise.resolve(cached.exists);
  }
  const pending = inFlightProbes.get(key);
  if (pending) return pending;
  const params = new URLSearchParams({ path, root });
  const probe = (async () => {
    try {
      const res = await fetch(`/api/fs/exists?${params.toString()}`);
      const data = (await res.json().catch(() => null)) as { exists?: unknown } | null;
      return res.ok && data?.exists === true;
    } catch {
      return false;
    }
  })().then((exists) => {
    verdictCache.set(key, { settledAt: Date.now(), exists });
    return exists;
  }).finally(() => inFlightProbes.delete(key));
  inFlightProbes.set(key, probe);
  return probe;
}

/** Drop the shared verdicts. Tests that change a scope's files call this. */
export function forgetInlineFileVerdicts(): void {
  verdictCache.clear();
  inFlightProbes.clear();
}

interface Verdicts {
  /** The workspace the verdicts belong to; a different root starts over. */
  root: string | null;
  byPath: Map<string, boolean>;
}

/**
 * The reference paths that exist, for the current message and workspace.
 *
 * Verdicts live in a ref so a streaming re-render does not re-ask about spans
 * that are already settled; `revision` is the only thing that repaints. A path
 * that appears later (the agent finished writing the sentence) is probed once.
 */
export function useVerifiedInlineFiles(references: readonly InlineFileReference[]): ReadonlySet<string> {
  // The layout publishes the workspace in an EFFECT (`PluginBootstrap`) and on
  // every switch, so a one-time read left a message that mounted before
  // publication with `root: null` forever. Subscribing re-runs the probe when
  // the root arrives or changes. Same pattern as `usePluginSlotContext`.
  const [root, setRoot] = useState<string | null>(() => pluginContext().workspacePath);
  useEffect(() => subscribePluginContext((next) => setRoot(next.workspacePath)), []);
  const verdicts = useRef<Verdicts>({ root, byPath: new Map() });
  const inFlight = useRef(new Set<string>());
  /** Paths whose cached "missing" is being re-asked, so they skip the cache. */
  const recheck = useRef(new Set<string>());
  const alive = useRef(true);
  const [revision, setRevision] = useState(0);
  const [probeNonce, setProbeNonce] = useState(0);

  /** Forget every "missing" verdict; the probe effect asks about them again. */
  const reprobeMissing = () => {
    let changed = false;
    for (const [path, exists] of verdicts.current.byPath) {
      if (exists) continue;
      verdicts.current.byPath.delete(path);
      recheck.current.add(path);
      changed = true;
    }
    if (changed) setProbeNonce((value) => value + 1);
  };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // A negative verdict is not forever: the agent often mentions a file in the
  // sentence that creates it, so the streaming render can ask before the file
  // exists. Retry once the message stops changing, and again when the reader
  // comes back to the window (a file created by another tool or process).
  useEffect(() => {
    const win = globalThis.window;
    const doc = globalThis.document;
    const onAttention = () => reprobeMissing();
    window.addEventListener('focus', onAttention);
    document.addEventListener('visibilitychange', onAttention);
    return () => {
      win.removeEventListener('focus', onAttention);
      doc.removeEventListener('visibilitychange', onAttention);
    };
  }, []);
  useEffect(() => {
    const timer = setTimeout(reprobeMissing, 1_200);
    return () => clearTimeout(timer);
  }, [references]);

  const paths = useMemo(() => {
    const unique = new Set<string>();
    for (const reference of references) unique.add(reference.path);
    return [...unique];
  }, [references]);
  // A string dep keeps the effect stable while the parse produces a new array
  // with the same content (every streaming tick does).
  const pathKey = paths.join('\n');

  useEffect(() => {
    if (verdicts.current.root !== root) {
      verdicts.current = { root, byPath: new Map() };
      inFlight.current = new Set();
      recheck.current = new Set();
    }
    if (!root) return;
    const current = verdicts.current.byPath;
    const unknown = paths.filter((path) => !current.has(path) && !inFlight.current.has(path));
    if (unknown.length === 0) return;
    for (const path of unknown) inFlight.current.add(path);
    const scope = root;

    void (async () => {
      // Re-asked paths skip the reuse caches, or the retry would get the same
      // stale "missing" back without asking the disk again.
      const fresh = new Set<string>();
      for (const path of unknown) if (recheck.current.delete(path)) fresh.add(path);
      const needsIndex = unknown.some((path) => !path.includes('/'));
      const freshIndex = unknown.some((path) => !path.includes('/') && fresh.has(path));
      const entries = needsIndex ? await loadQuickOpenIndex(scope, undefined, freshIndex) : [];
      const answers = await Promise.all(
        unknown.map(async (path): Promise<[string, boolean]> => [
          path,
          path.includes('/')
            ? await probeInlineFileExists(scope, path, fresh.has(path))
            : chooseFileTarget({ path }, entries).kind !== 'literal',
        ]),
      );
      // The component may have unmounted, or the workspace switched, while the
      // requests were in flight; a verdict for the wrong scope is not stored.
      if (verdicts.current.root !== scope) return;
      for (const [path, exists] of answers) {
        inFlight.current.delete(path);
        verdicts.current.byPath.set(path, exists);
      }
      if (alive.current) setRevision((value) => value + 1);
    })();
  }, [pathKey, root, probeNonce]);

  return useMemo(() => {
    const verified = new Set<string>();
    if (verdicts.current.root === root) {
      for (const [path, exists] of verdicts.current.byPath) if (exists) verified.add(path);
    }
    return verified;
    // `revision` is the repaint signal for the mutable verdict map.
  }, [revision, root, pathKey]);
}
