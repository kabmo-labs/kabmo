/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * GET /api/chat/prompt-history — the composer's ArrowUp recall list.
 *
 * `?sessionId=` scopes it to one chat; without it the answer is the merged
 * list across every session, which is what a pending `new-…` chat shows.
 * Newest first, deduplicated, capped (see `PROMPT_HISTORY_LIMIT`).
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs, LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { clearPromptHistory, deletePromptRecord, listPromptRecords, listPrompts } from '@/server/lib/chat/prompt-history.server';
import { PROMPT_HISTORY_LIMIT } from '@/server/lib/chat/schema.server';
import { methodNotAllowed } from '@/server/lib/route-adapter';

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('sessionId');
  const requested = Number(url.searchParams.get('limit') ?? PROMPT_HISTORY_LIMIT);
  const limit = Number.isFinite(requested)
    ? Math.min(Math.max(Math.trunc(requested), 1), PROMPT_HISTORY_LIMIT)
    : PROMPT_HISTORY_LIMIT;
  try {
    if (url.searchParams.get('records') === '1') {
      return json({ records: await listPromptRecords(sessionId, limit) });
    }
    return json({ prompts: await listPrompts(sessionId, limit) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}

export async function action({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'DELETE') return methodNotAllowed({ request, params });
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('sessionId');
  if (url.searchParams.get('all') === '1') {
    try {
      return json({ ok: true, removed: await clearPromptHistory(sessionId) });
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
    }
  }
  const id = Number(url.searchParams.get('id'));
  if (!Number.isInteger(id) || id <= 0) {
    return json({ error: 'Expected ?id= or ?all=1' }, { status: 400 });
  }
  try {
    const removed = await deletePromptRecord(id);
    if (!removed) return json({ error: 'Prompt not found' }, { status: 404 });
    return json({ ok: true, id });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 });
  }
}
