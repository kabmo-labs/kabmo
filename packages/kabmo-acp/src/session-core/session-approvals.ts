/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The approvals one ACP session is holding, as the `HarnessSession` contract
 * exposes them.
 *
 * A `session/request_permission` blocks the agent's turn, so the queue IS state
 * the client must be able to read after a reload and answer by id. Split from
 * `session.ts` because none of it is session lifecycle: it is a read and two
 * writes over `PendingPermissions`.
 */

import { settlePermissionDialog } from '@kabmo-labs/kabmo-acp/session-config/session-config';
import type { PendingPermissions } from '@kabmo-labs/kabmo-acp/client/permissions';
import type { PendingElicitations } from '@kabmo-labs/kabmo-acp/client/elicitations';
import { saveSessionApproveAll } from '@kabmo-labs/kabmo-session/approval';
import type { AcpId } from '@kabmo-labs/kabmo-acp/protocol/protocol';
import type { AgentEvent } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';
import { ACP_CONFIG_EFFECTS } from './config-effects';

/** The process slice answering a dialog needs. */
export interface AcpPermissionResponder {
  respond(id: string | number, result: unknown): void;
}

/** Dialogs a reattaching client has to draw again: approvals and elicitations. */
export function acpPendingDialogs(
  permissions: PendingPermissions,
  elicitations: PendingElicitations,
): Record<string, unknown>[] {
  // Widened for the shared `HarnessSession` contract, which predates the dialog
  // shape; every field the client reads is present.
  return [
    ...elicitations.pendingDialogs(),
    ...permissions.pendingDialogs(),
  ] as unknown as Record<string, unknown>[];
}

/** Answer one parked request with the option the operator clicked (or a yes/no
 *  decision when the frame carried no list). Returns the key it just granted,
 *  so the caller can persist a standing "always allow". */
export function answerAcpDialog(
  permissions: PendingPermissions,
  responder: AcpPermissionResponder,
  dialogId: string,
  confirmed: boolean,
  optionId?: string,
  /** The PARENT chat id: a child's grant is stored under the chat the operator
   *  will reopen, not under an agent-side child id Kabmo cannot address. */
  grantSessionId?: string,
): string | null {
  return settlePermissionDialog(permissions, responder, dialogId, {
    confirmed,
    ...(optionId ? { optionId } : {}),
    ...(grantSessionId ? { grantSessionId } : {}),
  }, ACP_CONFIG_EFFECTS);
}

/** The session slice "approve all" drives. */
export interface AcpApproveAllHost {
  readonly sessionId: string;
  readonly permissions: PendingPermissions;
  respond(id: AcpId, result: unknown): void;
  emit(event: AgentEvent): void;
}

/**
 * Answer every parked approval with its allow option, then auto-answer the
 * requests that follow for the rest of the session.
 *
 * The agent parks a turn on each request, so clearing the flag alone would
 * leave the dialogs already on screen blocking their tool calls. Every entry is
 * drained and answered here; a `cancel` frame tells the other tabs to drop the
 * dialogs this click just resolved.
 */
export async function approveAllAcpDialogs(host: AcpApproveAllHost): Promise<void> {
  const drained = host.permissions.drain();
  host.permissions.approveAll = true;
  for (const entry of drained) {
    const picked = host.permissions.optionFor(entry, true);
    host.respond(entry.id, picked
      ? { outcome: { outcome: 'selected', optionId: picked.optionId } }
      : { outcome: { outcome: 'cancelled' } });
    host.emit({
      type: 'extension_ui_request',
      id: `approve-all-${entry.requestId}`,
      method: 'cancel',
      targetId: entry.requestId,
    } as unknown as AgentEvent);
  }
  try {
    await saveSessionApproveAll(host.sessionId);
  } catch (cause) {
    host.emit({
      type: 'notice',
      level: 'error',
      message: `This session keeps approving tools, but the choice could not be saved: ${cause instanceof Error ? cause.message : String(cause)}`,
    });
  }
}
