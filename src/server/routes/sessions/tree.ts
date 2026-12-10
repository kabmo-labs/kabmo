/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * GET /api/sessions/:sessionId/tree — the session's branch tree as flat rows.
 *
 * A live omp child owns the leaf, so it answers `get_tree`; a chat with no
 * process is parsed from its JSONL, which is the only place the tree exists.
 * The two payloads are normalized by `session-tree/view` so the overlay cannot
 * draw one shape for a running chat and another for a reopened one.
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { resolveSessionFileOr404 } from '@kabmo-labs/kabmo-omp/session-locator';
import { sessionTreeFromFileText, sessionTreeFromNodes } from '@kabmo-labs/kabmo-omp/session-tree/view';
import { asOmpSession, getLiveSession, harnessOfSession } from '@/server/lib/omp/rpc/session-registry';

export async function getSessionTree({ params }: LoaderFunctionArgs) {
  const sessionId = params.sessionId;
  if (!sessionId) return json({ error: 'Session id is required' }, { status: 400 });

  const live = getLiveSession(sessionId);
  if (live && harnessOfSession(live) !== 'omp-rpc') {
    return json(
      { error: 'This harness keeps its own transcript; Kabmo cannot read its branch tree.', code: 'tree_unsupported' },
      { status: 409 },
    );
  }
  const omp = asOmpSession(live);
  if (omp?.isAlive()) {
    try {
      const payload = await omp.proc.sendCommand<{ tree?: unknown; leafId?: string | null }>(
        { type: 'get_tree' },
        5_000,
      );
      return json({
        tree: sessionTreeFromNodes(payload?.tree, payload?.leafId ?? null),
        live: true,
      });
    } catch (error) {
      // A wedged command loop must not hide the tree the file still describes.
      // Falling through costs one read and keeps the overlay usable.
      if (!(error instanceof Error)) throw error;
    }
  }

  const resolved = await resolveSessionFileOr404(sessionId);
  if ('response' in resolved) return resolved.response;
  try {
    const text = await Bun.file(resolved.filePath).text();
    return json({ tree: sessionTreeFromFileText(text), live: false });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'Could not read the session file' },
      { status: 500 },
    );
  }
}