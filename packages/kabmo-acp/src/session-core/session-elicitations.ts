/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The server half of ACP elicitation: park the request, answer it exactly once.
 *
 * `elicitation/create` BLOCKS the agent like an approval does, so the answer is
 * a JSON-RPC result (`{action, content}`) rather than a prompt. The card sends
 * its picks through the existing `extension_ui_response` command; this module
 * decides whether that id names an elicitation and maps the picks back to the
 * schema the agent asked with.
 */

import { elicitationContent, PendingElicitations, type ElicitationEntry } from '@kabmo-labs/kabmo-acp/client/elicitations';
import { ACP_ERROR } from '@kabmo-labs/kabmo-acp/protocol/protocol';
import { isRecord } from '@kabmo-labs/kabmo-guards';
import { reportAwaitingInput } from '@kabmo-labs/kabmo-live-sessions';
import type { AcpId } from '@kabmo-labs/kabmo-acp/protocol/protocol';
import type { AgentEvent } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';

export { PendingElicitations };

export interface ElicitationRequestHost {
  readonly sessionId: string;
  readonly elicitations: PendingElicitations;
  emit: (event: AgentEvent) => void;
}

export type ElicitationRequestAnswer =
  | { answered: true; result: unknown }
  | { answered: false; message: string; code?: number }
  | { answered: false; deferred: true };

/** One answer a card sends for a form elicitation. */
export interface ElicitationInputAnswer {
  id: string;
  selectedOptions: string[];
  customInput?: string;
}

function answersOf(command: Record<string, unknown>): ElicitationInputAnswer[] | null {
  if (!Array.isArray(command.answers)) return null;
  return command.answers.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.id !== 'string') return [];
    return [{
      id: entry.id,
      selectedOptions: Array.isArray(entry.selectedOptions)
        ? entry.selectedOptions.filter((label): label is string => typeof label === 'string')
        : [],
      ...(typeof entry.customInput === 'string' ? { customInput: entry.customInput } : {}),
    }];
  });
}

function responseFor(entry: ElicitationEntry, command: Record<string, unknown>): Record<string, unknown> {
  const answers = answersOf(command);
  if (command.cancelled === true || !answers) return { action: 'cancel' };
  return { action: 'accept', content: elicitationContent(entry.schema, answers) };
}

/** Park one `elicitation/create`; a URL form is not advertised. */
export function answerElicitationRequest(
  host: ElicitationRequestHost,
  id: AcpId,
  params: Record<string, unknown>,
): ElicitationRequestAnswer {
  const mode = typeof params.mode === 'string' ? params.mode : '';
  // The capability advertises form only. A URL elicitation is a promise this
  // client cannot keep (no secure out-of-band browser surface).
  const schema = isRecord(params.requestedSchema) ? params.requestedSchema : null;
  if ((mode !== 'form' && mode !== '') || !schema || !isRecord(schema.properties) || Object.keys(schema.properties).length === 0) {
    return {
      answered: false,
      message: mode === 'form' || mode === ''
        ? 'A form elicitation needs a requestedSchema with at least one property'
        : `Kabmo does not implement ${mode} elicitation`,
      code: ACP_ERROR.invalidParams,
    };
  }
  const dialog = host.elicitations.add(id, params);
  host.emit(dialog as unknown as AgentEvent);
  // Same notice as an approval: the agent is parked even when no page is open.
  void reportAwaitingInput(host.sessionId);
  return { answered: false, deferred: true };
}

export interface ElicitationResponder {
  respond(id: AcpId, result: unknown): void;
}

/** Answer a parked elicitation. False means the id belongs to an approval. */
export function answerAcpElicitation(
  elicitations: PendingElicitations,
  responder: ElicitationResponder,
  requestId: string,
  command: Record<string, unknown>,
): boolean {
  const entry = elicitations.take(requestId);
  if (!entry) return false;
  responder.respond(entry.id, responseFor(entry, command));
  return true;
}

/** Withdraw one elicitation with the spec's `cancel` action. */
export function cancelAcpElicitation(
  elicitations: PendingElicitations,
  responder: ElicitationResponder,
  requestId: string,
): boolean {
  const entry = elicitations.take(requestId);
  if (!entry) return false;
  responder.respond(entry.id, { action: 'cancel' });
  return true;
}

/** Cancel every parked elicitation — the v1 half of `session/cancel`. */
export function cancelAllAcpElicitations(
  elicitations: PendingElicitations,
  responder: ElicitationResponder,
): number {
  const drained = elicitations.drain();
  for (const entry of drained) responder.respond(entry.id, { action: 'cancel' });
  return drained.length;
}
