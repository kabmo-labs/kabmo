/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * GET /api/telemetry/prompt?sessionId= — the live agent's own context, as text.
 *
 * `get_state` already carries the composed system prompt and the tool
 * definitions the next request will send. The context panel used to show only
 * token totals, so "what is actually in my context" was answerable solely from
 * the TUI's `/context` overlay. This route exposes that same snapshot, scoped
 * to the session's live child.
 *
 * A session with no child has no live prompt to read: the next spawn rebuilds
 * it from config, and inventing one here would be a plausible lie. The answer
 * says so instead.
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { isMockMode } from '@kabmo-labs/kabmo-runtime-flags';
import { asOmpSession, getLiveSession } from '@/server/lib/omp/rpc/session-registry';

interface ToolSnapshot {
  name?: unknown;
  description?: unknown;
  parameters?: unknown;
}

export async function loader({ request }: LoaderFunctionArgs) {
  const sessionId = new URL(request.url).searchParams.get('sessionId');
  if (!sessionId) return json({ error: 'Session id is required' }, { status: 400 });
  if (isMockMode()) {
    return json({ available: false, reason: 'The live prompt is unavailable in mock mode.' });
  }

  const live = asOmpSession(getLiveSession(sessionId));
  if (!live?.isAlive()) {
    return json({
      available: false,
      reason: 'This session is not running. Send a message, then reopen this view to inspect its live prompt.',
    });
  }

  try {
    const state = await live.proc.sendCommand<{
      systemPrompt?: string[];
      dumpTools?: ToolSnapshot[];
      model?: { id?: string; provider?: string; name?: string };
      thinkingLevel?: string;
      contextUsage?: { tokens?: number; contextWindow?: number; percent?: number } | null;
    }>({ type: 'get_state' }, 15_000);

    const tools = Array.isArray(state?.dumpTools)
      ? state.dumpTools
        .filter((tool) => typeof tool?.name === 'string')
        .map((tool) => ({
          name: String(tool.name),
          description: typeof tool.description === 'string' ? tool.description : '',
          parameters: tool.parameters ?? null,
        }))
      : [];

    return json({
      available: true,
      systemPrompt: Array.isArray(state?.systemPrompt) ? state.systemPrompt : [],
      tools,
      model: state?.model ?? null,
      thinkingLevel: state?.thinkingLevel ?? null,
      contextUsage: state?.contextUsage ?? null,
    });
  } catch (error) {
    return json({
      available: false,
      reason: error instanceof Error ? error.message : 'The agent did not answer the prompt read.',
    });
  }
}