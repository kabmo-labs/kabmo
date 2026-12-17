/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The restore dialog's server conversation: a dry-run preview when the dialog
 * opens, per-file conflict choices, and an apply that carries the preview's
 * `planDigest`. A 409 plan-changed answer replaces the preview with the fresh
 * plan, so the reader reviews the new state before confirming again.
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import type { RestoreConflictChoice, RestoreDirection, RestoreScope } from '@/shared/lib/changes/restore-types';

export interface RestorePlanAction {
  kind: 'write' | 'delete' | 'mkdir' | 'skip' | 'conflict';
  path: string;
  displayPath: string;
  digest?: string;
  bytes?: number;
  hasPriorContent?: boolean;
  backupOf?: string;
  overwroteConflict?: boolean;
  reason?: string;
  detail?: string;
  currentExists?: boolean;
  currentDigest?: string | null;
  expectedExists?: boolean;
  expectedDigest?: string | null;
  attribution?: { tool?: string; agent?: string; parent?: string; toolCallId?: string };
}

export interface RestorePlanGap {
  at: number;
  reason: string;
  detail?: string;
  path?: string;
  runId?: string;
}

export interface RestorePlanBody {
  success?: boolean;
  error?: string;
  code?: string;
  root?: string;
  direction?: RestoreDirection;
  planDigest?: string;
  complete?: boolean;
  summary?: { writes: number; deletes: number; mkdirs: number; skips: number; conflicts: number; backups: number };
  actions?: RestorePlanAction[];
  gaps?: RestorePlanGap[];
  applied?: RestorePlanAction[];
  journalNoteAt?: number;
}

export interface UseRestoreChangesResult {
  loading: boolean;
  applying: boolean;
  error: string | null;
  plan: RestorePlanBody | null;
  planDigest: string | null;
  choices: Record<string, RestoreConflictChoice>;
  setChoice: (path: string, choice: RestoreConflictChoice) => void;
  acknowledgeGaps: boolean;
  setAcknowledgeGaps: (value: boolean) => void;
  apply: () => Promise<boolean>;
  reload: () => Promise<void>;
}

async function postRestore(
  sessionId: string,
  body: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; data: RestorePlanBody | null }> {
  const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/changes/restore`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => null)) as RestorePlanBody | null;
  return { ok: response.ok, status: response.status, data };
}

export function useRestoreChanges(
  sessionId: string,
  scope: RestoreScope,
  direction: RestoreDirection = 'before',
): UseRestoreChangesResult {
  const { path, runId, from, to } = scope;
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<RestorePlanBody | null>(null);
  const [planDigest, setPlanDigest] = useState<string | null>(null);
  const [choices, setChoices] = useState<Record<string, RestoreConflictChoice>>({});
  const [acknowledgeGaps, setAcknowledgeGaps] = useState(false);

  const scopeBody = useCallback(() => ({
    ...(path !== undefined ? { path } : {}),
    ...(runId !== undefined ? { runId } : {}),
    ...(from !== undefined ? { from } : {}),
    ...(to !== undefined ? { to } : {}),
  }), [path, runId, from, to]);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { ok, status, data } = await postRestore(sessionId, {
        mode: 'dry-run', direction, ...scopeBody(),
      });
      if (!ok || !data?.success) {
        setError(data?.error ?? `Failed to preview the restore (HTTP ${status})`);
        if (data?.actions) {
          setPlan(data);
          setPlanDigest(data.planDigest ?? null);
        }
        return;
      }
      setPlan(data);
      setPlanDigest(data.planDigest ?? null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to preview the restore');
    } finally {
      setLoading(false);
    }
  }, [sessionId, direction, scopeBody]);

  useEffect(() => {
    setChoices({});
    setAcknowledgeGaps(false);
    void reload();
  }, [reload]);

  const setChoice = useCallback((key: string, choice: RestoreConflictChoice) => {
    setChoices((current) => ({ ...current, [key]: choice }));
  }, []);

  const apply = useCallback(async (): Promise<boolean> => {
    if (!planDigest) {
      setError('Preview the restore before applying it.');
      return false;
    }
    setApplying(true);
    setError(null);
    try {
      const { ok, status, data } = await postRestore(sessionId, {
        mode: 'apply',
        direction,
        planDigest,
        ...scopeBody(),
        ...(Object.keys(choices).length > 0 ? { choices } : {}),
        ...(acknowledgeGaps ? { allowIncomplete: true } : {}),
      });
      if (!ok || !data?.success) {
        if (data?.actions) setPlan(data);
        if (data?.planDigest) setPlanDigest(data.planDigest);
        setError(data?.error ?? `Failed to restore the workspace (HTTP ${status})`);
        return false;
      }
      setPlan(data);
      return true;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to restore the workspace');
      return false;
    } finally {
      setApplying(false);
    }
  }, [sessionId, direction, planDigest, scopeBody, choices, acknowledgeGaps]);

  return {
    loading,
    applying,
    error,
    plan,
    planDigest,
    choices,
    setChoice,
    acknowledgeGaps,
    setAcknowledgeGaps,
    apply,
    reload,
  };
}
