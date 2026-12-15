/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Agent→client requests for an ACP session.
 *
 * Every branch answers or refuses — an unanswered call parks the turn — and the
 * approval branch is the same code the in-process tier uses, so a dialog and an
 * auto-answer cannot disagree.
 */

import { isRecord } from '@kabmo-labs/kabmo-guards';
import { answerPermissionRequest, cancelAcpPermission } from './session-permissions';
import { answerElicitationRequest, cancelAcpElicitation } from './session-elicitations';
import { handleAcpFsRequest, isAcpFsMethod } from '@kabmo-labs/kabmo-acp/client/client-fs';
import { ACP_ERROR } from '@kabmo-labs/kabmo-acp/protocol/protocol';
import { normalizePermissionParams } from '@kabmo-labs/kabmo-acp/protocol/v2';
import type { AcpId, AcpProtocolVersion } from '@kabmo-labs/kabmo-acp/protocol/protocol';
import type { PendingPermissions } from '@kabmo-labs/kabmo-acp/client/permissions';
import type { PendingElicitations } from '@kabmo-labs/kabmo-acp/client/elicitations';
import type { AcpSubagents } from '@kabmo-labs/kabmo-acp/mapper/subagents';
import type { AcpPlanTracker } from '@kabmo-labs/kabmo-acp/control/acp-plan';
import { noteAcpPlanChange } from '@kabmo-labs/kabmo-acp/session-core/acp-plan-state.server';
import type { AgentEvent } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';
import type { ApprovalMode } from '@kabmo-labs/kabmo-omp/access-mode';

export interface AcpClientRequestHost {
  readonly sessionId: string;
  readonly cwd: string;
  readonly protocol: AcpProtocolVersion;
  accessMode: ApprovalMode;
  permissions: PendingPermissions;
  /** Form elicitations the agent is parked on. */
  elicitations: PendingElicitations;
  /** The announced children: a child's request must name the child, and its
   *  `fs/*` calls are confined to the child's own working directory. */
  readonly subagents?: AcpSubagents;
  /** Keyed plans; Cursor's todo request writes the main list. */
  readonly plans?: AcpPlanTracker;
  /** The published card behind a permission patch that names only its toolCallId (omp 19.7.0). */
  toolCallIdentity?: (toolCallId: string) => { kind?: string; title?: string } | undefined;
  emit: (event: AgentEvent) => void;
}

/**
 * Fill the kind/title a permission patch omits from the card its toolCallId
 * already names. omp 19.7.0 routes ordinary approvals through
 * `session/request_permission` as a PATCH on the published call: the patch
 * carries the id and rawInput but no kind or title, which left the access tier
 * unanswerable (`other` asks in every mode) and the dialog untitled.
 */
function linkedPermissionParams(
  host: AcpClientRequestHost,
  params: Record<string, unknown>,
): Record<string, unknown> {
  const toolCall = isRecord(params.toolCall) ? params.toolCall : undefined;
  const toolCallId = typeof toolCall?.toolCallId === 'string' && toolCall.toolCallId ? toolCall.toolCallId : undefined;
  const linked = toolCallId ? host.toolCallIdentity?.(toolCallId) : undefined;
  if (!toolCall || !linked) return params;
  const kindMissing = toolCall.kind === undefined || toolCall.kind === 'other';
  const titleMissing = toolCall.title === undefined;
  if (!kindMissing && !titleMissing) return params;
  return {
    ...params,
    toolCall: {
      ...toolCall,
      ...(kindMissing && linked.kind ? { kind: linked.kind } : {}),
      ...(titleMissing && linked.title ? { title: linked.title } : {}),
    },
  };
}

export type AcpClientRequestAnswer =
  | { answered: true; result: unknown }
  | { answered: false; message: string; code?: number }
  | { answered: false; deferred: true };

export function handleAcpClientRequest(
  host: AcpClientRequestHost,
  id: AcpId,
  method: string,
  params: Record<string, unknown>,
): Promise<AcpClientRequestAnswer> {
  if (method === 'session/request_permission') {
    // v2 restructured this call: a required `title` and an optional `subject`
    // replace the v1 `toolCall`. The approval queue keeps its v1 shape.
    const normalized = host.protocol === 2 ? normalizePermissionParams(params) : params;
    return answerPermissionRequest({
      sessionId: host.sessionId,
      accessMode: host.accessMode,
      permissions: host.permissions,
      ...(host.subagents ? { subagents: host.subagents } : {}),
      emit: (event) => host.emit(event),
    }, id, linkedPermissionParams(host, normalized));
  }
  // ACP's form elicitation is the ONLY way an adapter can ask a question. It
  // parks the agent exactly like an approval, and the ask card draws it.
  if (method === 'elicitation/create') return Promise.resolve(answerElicitationRequest(host, id, params));
  // The file surface the client advertised at `initialize`. Routed before the
  // refusal so an agent that took the advertisement at its word gets an answer.
  if (isAcpFsMethod(method)) {
    const subagents = host.subagents;
    return handleAcpFsRequest({
      cwd: host.cwd,
      sessionId: host.sessionId,
      ...(subagents
        ? {
            cwdFor: (sessionId: string | undefined) => (sessionId ? subagents.get(sessionId)?.cwd : undefined) ?? host.cwd,
            owns: (sessionId: string) => sessionId === host.sessionId || subagents.has(sessionId),
          }
        : {}),
      emit: (event) => host.emit(event),
    }, method, params);
  }
  // Cursor publishes its todo state as a REQUEST, not an ACP `plan` update:
  // `_cursor/update_todos` carries `{todos, merge}` and expects `{}` back
  // (measured from cursor-acp's proxy). Folding it into the tracker is what
  // lights the Todos panel on a direct `cursor-agent acp` chat.
  if (method === '_cursor/update_todos') {
    if (host.plans?.applyCursorUpdate(params)) {
      noteAcpPlanChange(host.sessionId, host.plans.entries, host.plans.documents);
    }
    return Promise.resolve({ answered: true, result: {} });
  }
  // Cursor asks the CLIENT to run a nested task (`cursor/task`, measured on
  // cursor-agent 2026.08.11). Answering `-32601` made its adapter fall back with
  // an error in the middle of a delegation the tool card had already drawn; an
  // empty result is what the adapter expects from a client that does not run
  // the child itself.
  if (method === 'cursor/task') return Promise.resolve({ answered: true, result: {} });
  // `-32601`, not "internal error": the agent decides from the code whether this
  // client simply lacks the method (Spec §Errors).
  return Promise.resolve({
    answered: false,
    message: `Kabmo does not implement ${method}`,
    code: ACP_ERROR.methodNotFound,
  });
}

/** The host a cancellation notification needs; `AcpSession` satisfies it. */
export interface AcpCancelHost {
  readonly permissions: PendingPermissions;
  readonly elicitations: PendingElicitations;
  respond(id: AcpId, result: unknown): void;
}

/**
 * Handle `$/cancel_request` — the agent withdrawing a request it made on this
 * client. The only long-lived one Kabmo parks is an approval, and ACP requires
 * the `cancelled` outcome for it. Returns false for a different method so the
 * caller keeps routing.
 */
export function handleAcpCancelRequest(
  host: AcpCancelHost,
  method: string,
  params: Record<string, unknown>,
): boolean {
  if (method !== '$/cancel_request') return false;
  const requestId = params.requestId;
  if (typeof requestId === 'string' || typeof requestId === 'number') {
    if (!cancelAcpElicitation(host.elicitations, host, String(requestId))) {
      cancelAcpPermission(host.permissions, host, requestId);
    }
  }
  return true;
}
