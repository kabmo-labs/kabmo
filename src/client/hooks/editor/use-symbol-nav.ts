/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The state behind one ⌘/Ctrl + click: the request in flight, the answer, the
 * menu's implementations row, and the jump.
 *
 * Each click ABORTS the previous request: the menu is anchored at the pointer,
 * and a slow answer for the previous identifier must not paint over the current
 * one. The same reason makes the result carry its own request — the menu closes
 * when the pointer leaves the surface and the next click can land anywhere.
 *
 * A `null` answer (whitespace, a comment, a string) closes the menu instead of
 * drawing an empty one: the gesture is not "show me something", it is "resolve
 * what I clicked", and there is nothing there.
 */

import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { setLineReveal } from '@/client/lib/line-reveal';
import { openFileInEditor } from '@/client/hooks/ui/open-file';
import { implementationTarget } from '@/shared/lib/code/nav/identifier';
import type {
  NavClickRequest,
  NavImplementationResult,
  NavLocation,
  NavReferencesResult,
  NavSymbolResult,
} from '@/shared/lib/code/nav/types';

export interface SymbolNavImplementations {
  loading: boolean;
  error: string | null;
  result: NavImplementationResult | null;
}

export interface SymbolNavReferences {
  loading: boolean;
  error: string | null;
  result: NavReferencesResult | null;
}

export interface SymbolNavState {
  request: NavClickRequest | null;
  loading: boolean;
  error: string | null;
  result: NavSymbolResult | null;
  implementations: SymbolNavImplementations;
  references: SymbolNavReferences;
  openAt: (request: NavClickRequest) => void;
  close: () => void;
  jump: (location: NavLocation) => void;
  openModule: (path: string) => void;
}

export interface UseSymbolNavOptions {
  /** Workspace-relative path of the file the surface is showing. */
  path: string;
  root?: string | null;
  repo?: string | null;
  /** Injected for tests; the default talks to `/api/fs/nav`. */
  fetchImpl?: typeof fetch;
}

const IDLE_IMPLEMENTATIONS: SymbolNavImplementations = { loading: false, error: null, result: null };
const IDLE_REFERENCES: SymbolNavReferences = { loading: false, error: null, result: null };

function scopeParams(root: string | null | undefined, repo: string | null | undefined): URLSearchParams {
  const params = new URLSearchParams();
  if (root) params.set('root', root);
  if (repo && repo !== '.') params.set('repo', repo);
  return params;
}

async function readJson<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) throw new Error(body?.error ?? `Request failed (${response.status})`);
  return body as T;
}

export function useSymbolNav({ path, root, repo, fetchImpl = fetch }: UseSymbolNavOptions): SymbolNavState {
  const [request, setRequest] = useState<NavClickRequest | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<NavSymbolResult | null>(null);
  const [implementations, setImplementations] = useState<SymbolNavImplementations>(IDLE_IMPLEMENTATIONS);
  const [references, setReferences] = useState<SymbolNavReferences>(IDLE_REFERENCES);
  const abortRef = useRef<AbortController | null>(null);
  const implementationsAbortRef = useRef<AbortController | null>(null);
  const referencesAbortRef = useRef<AbortController | null>(null);

  const abort = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    implementationsAbortRef.current?.abort();
    implementationsAbortRef.current = null;
    referencesAbortRef.current?.abort();
    referencesAbortRef.current = null;
  }, []);

  const close = useCallback(() => {
    abort();
    setRequest(null);
    setLoading(false);
    setError(null);
    setResult(null);
    setImplementations(IDLE_IMPLEMENTATIONS);
    setReferences(IDLE_REFERENCES);
  }, [abort]);

  useEffect(() => abort, [abort]);

  /** Every other file that names the symbol, fetched with it. */
  const loadReferences = useCallback(
    (symbol: NavSymbolResult) => {
      referencesAbortRef.current?.abort();
      const controller = new AbortController();
      referencesAbortRef.current = controller;
      const params = scopeParams(root, repo);
      params.set('name', symbol.identifier);
      params.set('language', symbol.language);
      setReferences({ loading: true, error: null, result: null });
      void (async () => {
        try {
          const answer = await readJson<NavReferencesResult>(
            await fetchImpl(`/api/fs/nav/references?${params.toString()}`, { signal: controller.signal }),
          );
          if (controller.signal.aborted) return;
          setReferences({ loading: false, error: null, result: answer });
        } catch (cause) {
          if (controller.signal.aborted) return;
          setReferences({
            loading: false,
            error: cause instanceof Error ? cause.message : 'Could not search references.',
            result: null,
          });
        }
      })();
    },
    [fetchImpl, repo, root],
  );

  /**
   * The implementations are fetched with the symbol rather than after a second
   * click: the list is the answer a reader wants for an interface, and the
   * rg-backed read is ~150 ms. Only a kind that can HAVE implementations asks
   * for it — a function is not "implemented", and asking made the menu say
   * "No implementations found." for something that never had one.
   */
  const loadImplementations = useCallback(
    (symbol: NavSymbolResult) => {
      implementationsAbortRef.current?.abort();
      const target = implementationTarget(symbol);
      if (!symbol.implementations || !target) {
        setImplementations(IDLE_IMPLEMENTATIONS);
        return;
      }
      const controller = new AbortController();
      implementationsAbortRef.current = controller;
      const params = scopeParams(root, repo);
      params.set('name', target.name);
      if (target.member) params.set('member', target.member);
      params.set('language', symbol.language);
      setImplementations({ loading: true, error: null, result: null });
      void (async () => {
        try {
          const answer = await readJson<NavImplementationResult>(
            await fetchImpl(`/api/fs/nav/implementations?${params.toString()}`, { signal: controller.signal }),
          );
          if (controller.signal.aborted) return;
          setImplementations({ loading: false, error: null, result: answer });
        } catch (cause) {
          if (controller.signal.aborted) return;
          setImplementations({
            loading: false,
            error: cause instanceof Error ? cause.message : 'Could not search implementations.',
            result: null,
          });
        }
      })();
    },
    [fetchImpl, repo, root],
  );

  const openAt = useCallback(
    (next: NavClickRequest) => {
      abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setRequest(next);
      setLoading(true);
      setError(null);
      setResult(null);
      setImplementations(IDLE_IMPLEMENTATIONS);
      setReferences(IDLE_REFERENCES);

      const params = scopeParams(root, repo);
      params.set('path', path);
      params.set('line', String(next.line));
      params.set('column', String(next.column));

      void (async () => {
        try {
          const answer = await readJson<NavSymbolResult | null>(
            await fetchImpl(`/api/fs/nav?${params.toString()}`, { signal: controller.signal }),
          );
          if (controller.signal.aborted) return;
          if (answer === null) {
            close();
            return;
          }
          setResult(answer);
          setLoading(false);
          loadImplementations(answer);
          loadReferences(answer);
        } catch (cause) {
          if (controller.signal.aborted) return;
          setError(cause instanceof Error ? cause.message : 'Could not resolve that identifier.');
          setLoading(false);
        }
      })();
    },
    [abort, close, fetchImpl, loadImplementations, loadReferences, path, repo, root],
  );

  const jump = useCallback(
    (location: NavLocation) => {
      // Publish the reveal BEFORE the open: a different file's surface only
      // exists after the tab switches, and the store is what it checks on mount.
      setLineReveal({ path: location.path, line: location.line, column: location.column, length: location.length });
      if (location.path !== path) {
        openFileInEditor({ path: location.path, root: root ?? undefined, repo: repo ?? undefined });
      }
      close();
    },
    [close, path, repo, root],
  );

  const openModule = useCallback(
    (modulePath: string) => {
      jump({ path: modulePath, line: 1, column: 1, length: 1, kind: 'module' });
    },
    [jump],
  );

  return { request, loading, error, result, implementations, references, openAt, close, jump, openModule };
}
