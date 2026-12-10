/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Composer ghost text: omp's word-completion side channel over HTTP.
 *
 * The server owns this bridge because the prediction engine lives in the omp
 * child, not in the browser and not in Kabmo's own model path. A session with
 * no live omp child has nothing to ask, so it answers `{ suffix: null }` rather
 * than spawning one just to complete a word.
 *
 * Two routes:
 *   POST /api/sessions/:sessionId/predict-word           { text, cursor } → { suffix }
 *   POST /api/sessions/:sessionId/predict-word/feedback  { text, cursor, suggestion, accepted }
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs } from '@kabmo-labs/kabmo-http';
import { isSinglePathSegment } from '@kabmo-labs/kabmo-paths/path-segment';
import { methodNotAllowed } from '@/server/lib/route-adapter';
import { getRpcSession } from '@/server/lib/omp/rpc/session-registry';
import {
  MAX_WORD_SUFFIX_CHARS,
  reportWordPrediction,
  requestWordPrediction,
} from '@/server/lib/omp/session/predict-word.server';

/** A draft longer than this is not a composer any more; refuse it early. */
const MAX_DRAFT_CHARS = 200_000;

interface WordPredictionBody {
  text: string;
  cursor: number;
}

interface WordPredictionFeedbackBody extends WordPredictionBody {
  suggestion: string;
  accepted: boolean;
}

/** Read one JSON body, or null for a malformed/absent one. */
async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value = await request.json();
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function predictionBody(body: Record<string, unknown> | null): WordPredictionBody | null {
  if (!body) return null;
  const { text, cursor } = body;
  if (typeof text !== 'string' || text.length > MAX_DRAFT_CHARS) return null;
  if (!Number.isInteger(cursor) || (cursor as number) < 0 || (cursor as number) > text.length) return null;
  return { text, cursor: cursor as number };
}

function feedbackBody(body: Record<string, unknown> | null): WordPredictionFeedbackBody | null {
  const base = predictionBody(body);
  if (!base || !body) return null;
  const { suggestion, accepted } = body;
  if (typeof suggestion !== 'string' || suggestion.length > MAX_WORD_SUFFIX_CHARS) return null;
  if (typeof accepted !== 'boolean') return null;
  return { ...base, suggestion, accepted };
}

function sessionIdFrom(params: Record<string, string | undefined>): string | null {
  const sessionId = params.sessionId;
  if (!sessionId || !isSinglePathSegment(sessionId)) return null;
  return sessionId;
}

/** A suffix for the word at `cursor`, or null when there is nothing to ghost. */
export async function predictWord({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST') return methodNotAllowed({ request, params });

  const sessionId = sessionIdFrom(params);
  if (!sessionId) return json({ error: 'Invalid session id' }, { status: 400 });
  const body = predictionBody(await readBody(request));
  if (!body) return json({ error: 'Expected { text, cursor }' }, { status: 400 });

  const session = getRpcSession(sessionId);
  if (!session?.isAlive()) return json({ suffix: null });
  try {
    return json({ suffix: await requestWordPrediction(session.proc, body.text, body.cursor) });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 502 },
    );
  }
}

/** Report whether a shown suffix was accepted or typed past, best effort. */
export async function predictWordFeedback({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST') return methodNotAllowed({ request, params });

  const sessionId = sessionIdFrom(params);
  if (!sessionId) return json({ error: 'Invalid session id' }, { status: 400 });
  const body = feedbackBody(await readBody(request));
  if (!body) return json({ error: 'Expected { text, cursor, suggestion, accepted }' }, { status: 400 });

  const session = getRpcSession(sessionId);
  if (!session?.isAlive()) return json({ success: false });
  try {
    await reportWordPrediction(session.proc, body);
    return json({ success: true });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 502 },
    );
  }
}
