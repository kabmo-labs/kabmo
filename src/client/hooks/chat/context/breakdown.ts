/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What fills the session's context window, read from the LIVE omp child.
 *
 * omp 19.9.0 answers two reads Kabmo's transcript-derived telemetry cannot:
 *
 *   - `get_context_breakdown` — tokens per category of omp's `/context` panel
 *     (system prompt, instruction files, skills, tools, user/assistant messages,
 *     thinking, tool output). The transcript holds per-message usage, not what
 *     the assembled prompt spends on each part.
 *   - `get_state.compactionBoundaries` — the share of the window at which
 *     automatic compaction runs, so the meter can say "compacts at N%" instead
 *     of letting the user guess.
 *
 * Both are observer-only reads: they are posted to `/api/agent/:id`, which
 * answers 409 `session_not_running` when Kabmo holds no child for the session
 * rather than booting one for a read. So `null` here means "no live child" —
 * a finished or never-started session — and the popover draws its rows only
 * while the child exists. Nothing is cached: the popover fetches when it
 * opens, which is the only moment the numbers are looked at.
 */

import { useEffect, useState } from 'preact/hooks';
import { isRecord } from '@kabmo-labs/kabmo-guards';
import type { CompactionBoundaries, ContextCategoryBreakdown } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';

export interface ContextBreakdownState {
  breakdown: ContextCategoryBreakdown | null;
  compaction: CompactionBoundaries | null;
  /** A sentence from the server when the read was refused or failed. */
  error: string | null;
}

function isBreakdown(value: unknown): value is ContextCategoryBreakdown {
  if (!isRecord(value)) return false;
  const { contextWindow, usedTokens, categories } = value;
  return typeof contextWindow === 'number' && typeof usedTokens === 'number' && Array.isArray(categories);
}

function isCompaction(value: unknown): value is CompactionBoundaries {
  return isRecord(value) && typeof value.thresholdPercent === 'number';
}

function isCategoryUsage(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string' && typeof value.label === 'string' && typeof value.tokens === 'number';
}

/** The fields of the agent route's envelope this read acts on, or `null` when the body is not one. */
function readEnvelope(body: unknown): { success: boolean; data: unknown; code: string; error: string } | null {
  if (!isRecord(body)) return null;
  return {
    success: body.success === true,
    data: body.data,
    code: typeof body.code === 'string' ? body.code : '',
    error: typeof body.error === 'string' ? body.error : '',
  };
}

async function postCommand(sessionId: string, type: string): Promise<unknown> {
  const res = await fetch(`/api/agent/${encodeURIComponent(sessionId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type }),
  });
  const envelope = readEnvelope(await res.json().catch(() => null));
  if (!res.ok || !envelope?.success) {
    // `session_not_running` is the normal answer for a session without a
    // child, not a failure to report.
    if (envelope?.code === 'session_not_running') return null;
    throw new Error(envelope?.error || `omp answered ${res.status}`);
  }
  return envelope.data;
}

/** Read the live breakdown and compaction position for `sessionId` when `open`. */
export function useContextBreakdown(sessionId: string | null, open: boolean): ContextBreakdownState {
  const [state, setState] = useState<ContextBreakdownState>({ breakdown: null, compaction: null, error: null });

  useEffect(() => {
    if (!sessionId || !open) return;
    let cancelled = false;
    setState({ breakdown: null, compaction: null, error: null });
    Promise.all([
      postCommand(sessionId, 'get_context_breakdown'),
      postCommand(sessionId, 'get_state'),
    ])
      .then(([breakdown, live]) => {
        if (cancelled) return;
        // A malformed answer is refused rather than partly drawn: one row of a
        // breakdown omp did not send reads as a measurement.
        const boundaries = isRecord(live) ? live.compactionBoundaries : undefined;
        setState({
          breakdown: isBreakdown(breakdown) && breakdown.categories.every(isCategoryUsage) ? breakdown : null,
          compaction: isCompaction(boundaries) ? boundaries : null,
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ breakdown: null, compaction: null, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, open]);

  return state;
}
