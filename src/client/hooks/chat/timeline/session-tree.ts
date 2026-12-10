/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Data and actions behind the session-tree overlay.
 *
 * The tree is read from `GET /api/sessions/:id/tree` (a live child answers
 * `get_tree`; a stopped chat is parsed from its JSONL). A move is the generic
 * agent command, because that route already owns the lazy spawn: a chat that
 * was reopened but never prompted has no child yet, and refusing the move
 * there would make the picker dead for exactly the chats it is most useful on.
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import type { SessionTreeRow } from '@kabmo-labs/kabmo-omp/session-tree/view';
import { postAgentCommand } from '@/client/hooks/chat/timeline/agent-command';

export interface SessionTreeState {
  rows: SessionTreeRow[];
  leafId: string | null;
  /** The child is alive and answered `get_tree`. */
  live: boolean;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

interface TreePayload {
  tree?: { rows?: SessionTreeRow[]; leafId?: string | null };
  live?: boolean;
  error?: string;
}

export function useSessionTree(sessionId: string | null, open: boolean): SessionTreeState {
  const [rows, setRows] = useState<SessionTreeRow[]>([]);
  const [leafId, setLeafId] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    if (!open || !sessionId || sessionId.startsWith('new-')) {
      setRows([]);
      setLeafId(null);
      setLive(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/sessions/${encodeURIComponent(sessionId)}/tree`)
      .then(async (res) => ({ ok: res.ok, body: (await res.json().catch(() => ({}))) as TreePayload }))
      .then(({ ok, body }) => {
        if (cancelled) return;
        if (!ok) {
          setError(body.error ?? 'Could not read the session tree');
          return;
        }
        setRows(body.tree?.rows ?? []);
        setLeafId(body.tree?.leafId ?? null);
        setLive(body.live === true);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not read the session tree');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, sessionId, revision]);

  return { rows, leafId, live, loading, error, reload };
}

export interface NavigateOptions {
  summarize?: boolean;
  customInstructions?: string;
}

export interface NavigateResult {
  ok: boolean;
  error?: string;
  cancelled?: boolean;
  editorText?: string;
  leafId?: string | null;
}

/** Move the leaf, then read the new one so the caller can reload the exact
 *  branch instead of assuming the file's last row is it. */
export async function navigateSessionTree(
  sessionId: string,
  entryId: string,
  options: NavigateOptions = {},
): Promise<NavigateResult> {
  try {
    const answer = await postAgentCommand(sessionId, {
      type: 'navigate_tree',
      entryId,
      ...(options.summarize ? { summarize: true } : {}),
      ...(options.customInstructions?.trim()
        ? { customInstructions: options.customInstructions.trim() }
        : {}),
    });
    if (answer.error) return { ok: false, error: answer.error };
    const data = (answer.data ?? {}) as { cancelled?: boolean; editorText?: string };
    if (data.cancelled) return { ok: false, cancelled: true };
    const tree = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/tree`)
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null) as TreePayload | null;
    return {
      ok: true,
      editorText: data.editorText,
      leafId: tree?.tree?.leafId ?? null,
    };
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : 'Could not move the session tree' };
  }
}

export async function setSessionTreeLabel(
  sessionId: string,
  entryId: string,
  label: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const answer = await postAgentCommand(sessionId, {
      type: 'set_label',
      entryId,
      ...(label.trim() ? { label: label.trim() } : {}),
    });
    return answer.error ? { ok: false, error: answer.error } : { ok: true };
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : 'Could not set the label' };
  }
}