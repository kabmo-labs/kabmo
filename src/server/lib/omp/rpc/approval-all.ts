/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * "Approve all for this session" on the omp RPC transport.
 *
 * omp parks the whole command loop on an approval `select`, so the flag alone
 * would leave every dialog already on screen — and every tool call behind it —
 * blocked. This module answers the parked approvals, tells other tabs to drop
 * them, and then answers every later approval before it is forwarded to a
 * client. The decision is persisted by the caller's spawn path; without that, an
 * idle reclaim or a model recovery would ask the operator again.
 */

import { isApprovalGateFrame, parseApprovalPrompt } from '@/shared/lib/chat/omp/approval-gate';
import { decisionForApproval } from '@/server/lib/approvals/store.server';
import { saveSessionApproveAll } from '@kabmo-labs/kabmo-session/approval';
import type { RpcProcess } from '@kabmo-labs/kabmo-omp/rpc-process/process';
import type { AgentEvent } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';

/** The fields this module reads from an `extension_ui_request`. */
interface ApprovalFrame {
  id?: unknown;
  title?: unknown;
  options?: unknown;
  approval?: unknown;
  /** omp 19.8.3 names the plan file on a plan approval; never a tool gate. */
  planFilePath?: unknown;
}

/** The label omp's own answer parser accepts as "allow", or null. */
function approvalLabel(frame: ApprovalFrame): string | null {
  const options = Array.isArray(frame.options)
    ? frame.options.filter((option): option is string => typeof option === 'string')
    : [];
  const title = typeof frame.title === 'string' ? frame.title : null;
  const planFilePath = typeof frame.planFilePath === 'string' ? frame.planFilePath : undefined;
  if (!isApprovalGateFrame({ title, options, approval: frame.approval === true, planFilePath })) return null;
  return options.find((option) => /^(approve|allow|yes)\b/i.test(option.trim())) ?? null;
}

/** The wrapper slice a frame-time auto-answer needs. */
export interface RpcAutoApprovalHost {
  autoApproveAll?: boolean;
  /** The session's working directory; used to match workspace approval policies. */
  cwd?: string;
  proc: Pick<RpcProcess, 'sendFrame'>;
}

/** The label omp's own answer parser accepts as "deny", or null. */
function denyLabel(frame: ApprovalFrame): string | null {
  const options = Array.isArray(frame.options)
    ? frame.options.filter((option): option is string => typeof option === 'string')
    : [];
  return options.find((option) => /^(deny|reject|no)\b/i.test(option.trim())) ?? null;
}

/** Evaluate workspace policies for an omp approval frame. */
function policyDecision(host: RpcAutoApprovalHost, frame: ApprovalFrame): 'allow' | 'deny' | 'ask' {
  if (!host.cwd) return 'ask';
  const title = typeof frame.title === 'string' ? frame.title : null;
  const prompt = parseApprovalPrompt(title);
  if (!prompt) return 'ask';
  const detail = prompt.details.find((line) => /^(command|path|file|target):/i.test(line));
  const colon = detail?.indexOf(':') ?? -1;
  const label = colon >= 0 ? detail!.slice(0, colon).toLowerCase() : '';
  const subject = colon >= 0 ? detail!.slice(colon + 1).trim() : '';
  const shellTool = /^(bash|sh|shell|zsh|exec|run|command)$/i.test(prompt.tool);
  const kind = label === 'command' || shellTool ? 'command' : label ? 'path' : 'any';
  return decisionForApproval({ workspaceRoot: host.cwd, tool: prompt.tool, harness: 'omp-rpc', kind, subject });
}

/** Answer an approval frame without forwarding it. True means "consumed". */
export function autoApproveRpcFrame(host: RpcAutoApprovalHost, frame: AgentEvent): boolean {
  const approval = frame as ApprovalFrame;
  const id = typeof approval.id === 'string' ? approval.id : '';
  const value = approvalLabel(approval);
  if (!id || !value) return false;
  const policy = policyDecision(host, approval);
  if (policy === 'deny') {
    const deny = denyLabel(approval);
    if (!deny) return false;
    host.proc.sendFrame({ type: 'extension_ui_response', id, value: deny });
    return true;
  }
  if (policy === 'allow') {
    host.proc.sendFrame({ type: 'extension_ui_response', id, value });
    return true;
  }
  if (host.autoApproveAll !== true) return false;
  host.proc.sendFrame({ type: 'extension_ui_response', id, value });
  return true;
}

/** The wrapper slice the click's own command needs. */
export interface RpcApproveAllHost extends RpcAutoApprovalHost {
  readonly sessionId: string;
  emit(event: AgentEvent): void;
  getPendingUiDialogs(): unknown[];
  resolvePendingUiDialog(id: string): void;
}

/**
 * Enable session-wide approval and release every approval already parked.
 *
 * A save failure is reported, not hidden: the live child keeps approving, but
 * the next respawn would ask again, and the operator needs to know why.
 */
export async function approveAllRpcDialogs(host: RpcApproveAllHost): Promise<void> {
  const parked = host.getPendingUiDialogs().flatMap((frame) => {
    const approval = frame as ApprovalFrame;
    const id = typeof approval.id === 'string' ? approval.id : '';
    const value = approvalLabel(approval);
    return id && value ? [{ id, value }] : [];
  });
  host.autoApproveAll = true;
  for (const { id, value } of parked) {
    host.proc.sendFrame({ type: 'extension_ui_response', id, value });
    host.resolvePendingUiDialog(id);
    host.emit({
      type: 'extension_ui_request',
      id: `approve-all-${id}`,
      method: 'cancel',
      targetId: id,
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
