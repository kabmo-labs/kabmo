/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One POST to `POST /api/agent/:sessionId`, answered as a value.
 *
 * Every client-side command that is not a prompt travels this route (mode
 * toggles, tree navigation, labels, context actions). One helper keeps the
 * three outcomes — accepted with data, refused with the server's sentence, or
 * refused by the transport — from being spelled slightly differently in each
 * caller, which is how one of them ends up reporting a refusal as success.
 */

export interface AgentCommandAnswer<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export async function postAgentCommand<T = unknown>(
  sessionId: string,
  body: Record<string, unknown>,
): Promise<AgentCommandAnswer<T>> {
  try {
    const res = await fetch(`/api/agent/${encodeURIComponent(sessionId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const answer = (await res.json().catch(() => ({}))) as { data?: T; error?: string };
    if (!res.ok) return { ok: false, error: answer.error ?? `Command failed (${res.status})` };
    return { ok: true, data: answer.data };
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : 'Command failed' };
  }
}