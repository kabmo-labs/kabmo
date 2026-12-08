/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The LAST frame of a background job, once its call has returned.
 *
 * 19.4.9 appends `{type:"custom", customType:"job_result",
 * data:{toolCallId, toolName, result}}` to the session when the job settles,
 * because the call's own persisted result is the job's "running" start. A
 * transcript rebuilt from the session takes the settled output, details and
 * images from this entry: the live card is settled by
 * `tool_execution_update` frames, so without folding this entry a reloaded
 * `bash` or `eval` card kept the early snapshot forever.
 */

import { isRecord } from '@kabmo-labs/kabmo-guards';
import { extractText } from '@kabmo-labs/kabmo-omp/session-parse/parse-message-blocks';
import { withoutShellTrace } from '@kabmo-labs/kabmo-omp/session-parse/shell-trace';
import { extractToolImages, type ToolImageRef } from '@kabmo-labs/kabmo-omp/session-parse/tool-images';

/** omp's `customType` for a job's recorded last frame. */
export const JOB_RESULT_CUSTOM_TYPE = 'job_result';

/** One recorded last frame, flattened to the fields a call row shows. */
export interface JobResultFrame {
  toolCallId: string;
  toolName: string;
  /** The job's output SO FAR: omp records a full snapshot, never a fragment. */
  output: string;
  details?: Record<string, unknown>;
  isError?: boolean;
  images?: ToolImageRef[];
}

/** The fields a call's collected result carries that a job frame can replace. */
export interface JobResultTarget {
  output: string;
  details?: Record<string, unknown>;
  isError?: boolean;
  images?: ToolImageRef[];
  durationMs?: number;
  startedAt?: number;
  pending?: boolean;
}

/**
 * `record` as a job's last frame, or undefined for every other entry — a
 * different `customType`, or one whose `data` names no call or carries no
 * result frame.
 */
export function jobResultFrame(record: Record<string, unknown>): JobResultFrame | undefined {
  if (record.type !== 'custom' || record.customType !== JOB_RESULT_CUSTOM_TYPE) return undefined;
  const data = isRecord(record.data) ? record.data : undefined;
  const result = isRecord(data?.result) ? data.result : undefined;
  const toolCallId = typeof data?.toolCallId === 'string' ? data.toolCallId : undefined;
  const toolName = typeof data?.toolName === 'string' ? data.toolName : undefined;
  if (!toolCallId || !toolName || !result) return undefined;
  const images = extractToolImages(result.content);
  const details = withoutShellTrace(isRecord(result.details) ? result.details : undefined);
  return {
    toolCallId,
    toolName,
    output: extractText(result.content),
    ...(details ? { details } : {}),
    ...(result.isError === true ? { isError: true } : {}),
    ...(images.length > 0 ? { images } : {}),
  };
}

/**
 * Fold every recorded job frame in `records` onto the call it belongs to —
 * the rebuilt transcript's final state for a `bash` or `eval` call that
 * returned while its job ran.
 *
 * Precedence matches the live fold: the frame's text and details win, but an
 * empty text or an absent details bag keeps what the call already carried
 * instead of erasing it. The call's start clock and duration stay, because the
 * frame measures neither.
 */
export function applyJobResults(
  records: readonly Record<string, unknown>[],
  outputs: Map<string, JobResultTarget>,
): void {
  for (const record of records) {
    const frame = jobResultFrame(record);
    if (!frame) continue;
    const existing = outputs.get(frame.toolCallId);
    const images = frame.images ?? existing?.images;
    const isError = frame.isError === true || existing?.isError;
    outputs.set(frame.toolCallId, {
      output: frame.output || existing?.output || '',
      details: frame.details ?? existing?.details,
      ...(isError ? { isError } : {}),
      ...(existing?.durationMs !== undefined ? { durationMs: existing.durationMs } : {}),
      ...(existing?.startedAt !== undefined ? { startedAt: existing.startedAt } : {}),
      ...(images ? { images } : {}),
    });
  }
}
