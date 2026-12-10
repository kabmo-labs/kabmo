/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * GET /api/sessions/:id/dump — the plain-text context snapshot.
 *
 * A live child contributes the composed system prompt and tool definitions;
 * the transcript is read from the session file on the active leaf, so a
 * branched chat dumps the branch it is showing. A stopped session still dumps
 * its messages and says the live halves are unavailable.
 *
 * The response is a download (a native shell cannot save a blob: URL), and the
 * `?probe=1` answer lets the client validate before handing over the URL.
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { findSessionFileById } from '@kabmo-labs/kabmo-omp/session-locator';
import { loadSessionMessages } from '@kabmo-labs/kabmo-omp/session-messages/messages';
import { buildDumpText, type DumpTool } from '@/shared/lib/chat/dump-text';
import { asOmpSession, getLiveSession } from '@/server/lib/omp/rpc/session-registry';
import { resolveActiveLeaf } from '@/server/routes/chat/active-leaf';

export async function dumpSession({ params, request }: LoaderFunctionArgs) {
  const sessionId = params.sessionId;
  if (!sessionId) return json({ error: 'Session id is required' }, { status: 400 });

  const filePath = await findSessionFileById(sessionId);
  if (!filePath) return json({ error: 'Session not found' }, { status: 404 });
  const name = `kabmo-dump-${sessionId.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40)}.txt`;
  const probe = new URL(request.url).searchParams.get('probe') === '1';
  if (probe) return json({ ok: true, name });

  let systemPrompt: string[] = [];
  let tools: DumpTool[] = [];
  let model: string | null = null;
  let thinkingLevel: string | null = null;

  const live = asOmpSession(getLiveSession(sessionId));
  if (live?.isAlive()) {
    try {
      const state = await live.proc.sendCommand<{
        systemPrompt?: string[];
        dumpTools?: DumpTool[];
        model?: { id?: string; name?: string };
        thinkingLevel?: string | null;
      }>({ type: 'get_state' }, 15_000);
      systemPrompt = Array.isArray(state?.systemPrompt) ? state.systemPrompt : [];
      tools = Array.isArray(state?.dumpTools)
        ? state.dumpTools.filter((tool) => typeof tool?.name === 'string')
        : [];
      model = state?.model?.name ?? state?.model?.id ?? null;
      thinkingLevel = state?.thinkingLevel ?? null;
    } catch {
      // A busy or wedged child leaves the messages half intact, which is the
      // useful half; the formatter states the live halves are unavailable.
    }
  }

  try {
    const messages = await loadSessionMessages(filePath, {
      leafId: await resolveActiveLeaf(sessionId, new URL(request.url).searchParams.get('leafId')),
    });
    const body = buildDumpText({ sessionId, model, thinkingLevel, systemPrompt, tools, messages });
    return new Response(body, {
      status: 200,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'content-disposition': `attachment; filename="${name}"`,
        'cache-control': 'no-store',
      },
    });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'Could not build the dump' },
      { status: 500 },
    );
  }
}