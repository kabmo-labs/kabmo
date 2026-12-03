/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What the composer will accept as an attachment.
 *
 * Two different ceilings, for two different reasons:
 *
 * - `MAX_ATTACHMENT_BYTES` is per FILE and applies to every attachment. A
 *   binary is refused at attach time, because an image travels base64-inline
 *   to the omp RPC (20 MB decoded per image there) and a file that only fails
 *   after the prompt is typed is a prompt the user cannot send. 10 MB decoded
 *   stays under that ceiling once base64 adds its third.
 * - The TEXT budget is about the prompt, not the wire: text contents are
 *   inlined, so a directory drop could otherwise push megabytes into one
 *   request.
 *
 * The same sentence is used by every refusal path — the composer's notice and
 * the send-time gate on a replayed attachment — so the two cannot name
 * different limits.
 */

import type { Attachment } from '@/shared/types';
import { attachmentName, attachmentSize, isTextAttachment } from '@/shared/lib/chat/attachments';

export const MAX_ATTACHED_TEXT_BYTES = 256 * 1024;
export const MAX_ATTACHED_TEXT_FILES = 10;

/** Largest single file the composer accepts. See the module header. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export interface AttachmentBudget {
  /** Files that fit the inline budget and may be attached. */
  accepted: File[];
  /** Text files refused because the budget was already spent. */
  skipped: File[];
}

/** Whether one file is larger than the composer accepts at all. */
export function isOversizedAttachment(file: Pick<File, 'size'>): boolean {
  return file.size > MAX_ATTACHMENT_BYTES;
}

/** User-facing reason files were refused for their size, or null when none were. */
export function describeOversizedAttachments(oversized: { name: string }[]): string | null {
  if (oversized.length === 0) return null;
  const limit = `${Math.round(MAX_ATTACHMENT_BYTES / 1024 / 1024)} MB`;
  if (oversized.length === 1) return `"${oversized[0].name}" was not attached — the largest allowed file is ${limit}.`;
  return `${oversized.length} files were not attached — the largest allowed file is ${limit}.`;
}

/**
 * Attachments past the per-file ceiling, with the name a refusal names.
 *
 * The composer refuses an oversized upload at attach time. This second read
 * exists for the replay paths — a seeded New Chat row, a queued item, a retry —
 * which carry the persisted `size` and no live `File`, so `addFiles` never saw
 * them.
 */
export function oversizedAttachments(
  attachments: Pick<Attachment, 'name' | 'size' | 'file'>[],
): { name: string }[] {
  return attachments
    .filter((attachment) => attachmentSize(attachment) > MAX_ATTACHMENT_BYTES)
    .map((attachment) => ({ name: attachmentName(attachment) }));
}

/** User-facing reason for a refusal, shared by every composer attach path. */
export function describeAttachmentBudget(skipped: File[]): string {
  const limit = `${MAX_ATTACHED_TEXT_FILES} text files / ${Math.round(MAX_ATTACHED_TEXT_BYTES / 1024)} KB total`;
  if (skipped.length === 1) return `"${skipped[0].name}" was not attached — inline limit is ${limit}.`;
  return `${skipped.length} text files were not attached — inline limit is ${limit}.`;
}

/**
 * Gate a batch of incoming files against the text-inline budget.
 *
 * Only text files are gated: their contents are inlined into the prompt, so a
 * directory drop can otherwise push megabytes into a single request. Images and
 * other binaries travel as payloads and are capped by the per-file ceiling.
 *
 * The budget spans the whole composer, not the batch — `existing` counts too,
 * so three successive drops of four text files stop at ten.
 */
export function applyTextAttachmentBudget(
  files: File[],
  existing: { name?: string; type?: string; size?: number; file?: File }[],
): AttachmentBudget {
  const accepted: File[] = [];
  const skipped: File[] = [];
  let textFiles = existing.filter((a) => isTextAttachment(a)).length;
  let textBytes = existing.reduce((total, a) => (isTextAttachment(a) ? attachmentSize(a) : total), 0);

  for (const file of files) {
    if (!isTextAttachment({ name: file.name, type: file.type, file })) {
      accepted.push(file);
      continue;
    }
    if (textFiles >= MAX_ATTACHED_TEXT_FILES || textBytes + file.size > MAX_ATTACHED_TEXT_BYTES) {
      skipped.push(file);
      continue;
    }
    textFiles += 1;
    textBytes += file.size;
    accepted.push(file);
  }

  return { accepted, skipped };
}
