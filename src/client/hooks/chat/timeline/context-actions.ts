/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The context panel's three verbs — compact, clear, handoff — as values.
 *
 * All three change what the NEXT request sees, so each one reports the child's
 * refusal sentence verbatim; a silent no-op here would look like a successful
 * compaction while the context stayed exactly as large.
 */

import { postAgentCommand } from '@/client/hooks/chat/timeline/agent-command';
import { publishClientSignal } from '@/client/lib/signals';

export interface ContextActionResult {
  ok: boolean;
  error?: string;
}

export async function compactSessionContext(
  sessionId: string,
  customInstructions?: string,
): Promise<ContextActionResult> {
  const answer = await postAgentCommand(sessionId, {
    type: 'compact',
    ...(customInstructions?.trim() ? { customInstructions: customInstructions.trim() } : {}),
  });
  return answer.ok ? { ok: true } : { ok: false, error: answer.error };
}

export async function clearSessionContext(sessionId: string): Promise<ContextActionResult> {
  const answer = await postAgentCommand(sessionId, { type: 'clear_context' });
  if (!answer.ok) return { ok: false, error: answer.error };
  // The JSONL keeps the pre-reset history; the timeline must collapse to the
  // new boundary, and it is a different surface from this panel.
  publishClientSignal('session-context-changed', { sessionId, reason: 'clear' });
  return { ok: true };
}

export async function handoffSessionContext(
  sessionId: string,
  customInstructions?: string,
): Promise<ContextActionResult> {
  const answer = await postAgentCommand(sessionId, {
    type: 'handoff',
    ...(customInstructions?.trim() ? { customInstructions: customInstructions.trim() } : {}),
  });
  if (!answer.ok) return { ok: false, error: answer.error };
  publishClientSignal('session-context-changed', { sessionId, reason: 'handoff' });
  return { ok: true };
}