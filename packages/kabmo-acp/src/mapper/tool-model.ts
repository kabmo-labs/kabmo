/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The accumulator's record for one in-flight tool call, and the frame that
 * closes it.
 *
 * Split from `tool-calls.ts` for the per-file ceiling; the seam is the data the
 * lifecycle owns. A companion adapter (`tool-calls.ts`) mutates these fields,
 * while this file only describes them and the final `tool_execution_end`.
 */

import type { AgentEvent } from '@kabmo-labs/kabmo-omp/contracts/events';
import type { AcpToolKind, AcpToolStatus } from '@kabmo-labs/kabmo-acp/protocol/protocol';
import { acpContentDetails, acpContentText, acpToolDetails, acpToolOutput } from './mapper';
import { resolveToolIdentity } from './tool-identity';

/** One tool call as the adapter has described it so far. `tool_call_update`
 *  patches every field but the id: omitted = unchanged, a value = replaced. */
export interface OpenTool {
  id: string;
  name: string;
  kind?: AcpToolKind;
  title?: string;
  status: AcpToolStatus;
  /** The accumulated `rawInput`; a later patch may replace it wholesale. */
  args?: Record<string, unknown>;
  /** The adapter's own kind, when it is not one of the spec's ten. */
  rawKind?: string;
  /** Output an adapter reported through `_meta.terminal_output` (pi-acp) or a
   *  v2 `terminal_update` (Claude's Bash). */
  metaOutput?: string;
  /** Exit status reported through `_meta.terminal_exit` or `exitStatus`. */
  metaExit?: number;
  rawOutput?: unknown;
  /** `tool_call(Update).content` — where some agents put the diff/output. */
  content?: unknown;
  locations?: unknown;
  startedAt: number;
}

/**
 * Whether an update for an id this client never drew carries anything to open
 * a card with. omp 19.7.0 closes an unpublished approval as a permission
 * request under an `omp-side:` id and then sends a status-only
 * `tool_call_update` for it; the client drew a dialog, not a card, so that
 * close must not mint an empty `tool` row in the transcript.
 */
export function opensCall(update: Record<string, unknown>): boolean {
  if (typeof update.name === 'string' && update.name) return true;
  if (typeof update.title === 'string' && update.title) return true;
  if (typeof update.kind === 'string' && update.kind) return true;
  if (update.rawInput !== undefined || update.content !== undefined || update.rawOutput !== undefined) return true;
  const identity = resolveToolIdentity(update);
  return identity.name !== undefined || identity.kind !== undefined;
}

export function isFinal(status: AcpToolStatus): boolean {
  return status === 'completed' || status === 'failed' || status === 'cancelled';
}

/** The `tool_execution_end` for a call that closes in the frame that creates
 *  it (some adapters send one completed `tool_call` and nothing else). */
export function endFrame(
  update: Record<string, unknown>,
  toolCallId: string,
  name: string,
  status: AcpToolStatus,
  meta: { output?: string; exitCode?: number } = {},
): AgentEvent {
  const baseDetails = acpToolDetails(update.rawOutput) ?? acpContentDetails(update.content);
  return {
    type: 'tool_execution_end',
    toolCallId,
    toolName: name,
    result: update.rawOutput ?? (update.content === undefined ? undefined : { content: update.content }),
    isError: status !== 'completed' || (meta.exitCode !== undefined && meta.exitCode !== 0),
    details: baseDetails || meta.exitCode !== undefined
      ? { ...baseDetails, ...(meta.exitCode !== undefined ? { exitCode: meta.exitCode } : {}) }
      : undefined,
    output: acpToolOutput(update.rawOutput) || acpContentText(update.content) || meta.output || '',
  };
}
