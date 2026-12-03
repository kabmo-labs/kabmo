/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What the composer will accept: the per-file byte ceiling and the text-inline
 * budget.
 *
 * Both are read on two different paths — a live upload (`addFiles`) and a
 * REPLAY of persisted state (a seeded New Chat row, a queued item, a retry) —
 * and a limit that only one path enforced is how an attachment sat as a chip
 * until the send failed.
 */

import { describe, expect, test } from 'bun:test';
import type { Attachment } from '@/shared/types';
import {
  applyTextAttachmentBudget,
  describeOversizedAttachments,
  isOversizedAttachment,
  MAX_ATTACHMENT_BYTES,
  oversizedAttachments,
} from '@/shared/lib/chat/attachment-budget';

function liveFile(name: string, body: string, type = ''): File {
  return new File([body], name, { type });
}

/** What the queue row and committed history actually hold. */
function replayed(attachments: Attachment[]): Attachment[] {
  return JSON.parse(JSON.stringify(attachments)) as Attachment[];
}

describe('inline budget', () => {
  test('counts replayed attachments, so repeated drops stop at the cap', () => {
    const existing = Array.from({ length: 10 }, (_, i) => ({ name: `f${i}.md`, type: 'text/markdown', size: 10, content: 'x' }));
    const { accepted, skipped } = applyTextAttachmentBudget([liveFile('extra.md', 'x', 'text/markdown')], existing);
    expect(accepted).toEqual([]);
    expect(skipped.map((f) => f.name)).toEqual(['extra.md']);
  });

  test('lets an image through when the text budget is spent', () => {
    const existing = Array.from({ length: 10 }, (_, i) => ({ name: `f${i}.md`, type: 'text/markdown', size: 10, content: 'x' }));
    const { accepted, skipped } = applyTextAttachmentBudget([liveFile('shot.png', 'x', 'image/png')], existing);
    expect(accepted.map((f) => f.name)).toEqual(['shot.png']);
    expect(skipped).toEqual([]);
  });
});

describe('per-file byte ceiling', () => {
  const limit = `${Math.round(MAX_ATTACHMENT_BYTES / 1024 / 1024)} MB`;

  test('accepts exactly the ceiling and refuses the next byte', () => {
    expect(isOversizedAttachment({ size: MAX_ATTACHMENT_BYTES })).toBe(false);
    expect(isOversizedAttachment({ size: MAX_ATTACHMENT_BYTES + 1 })).toBe(true);
  });

  test('names one refused file and counts a batch', () => {
    const big = liveFile('photo.jpg', 'x', 'image/jpeg');
    expect(describeOversizedAttachments([])).toBeNull();
    expect(describeOversizedAttachments([big])).toBe(`"photo.jpg" was not attached — the largest allowed file is ${limit}.`);
    expect(describeOversizedAttachments([big, big])).toBe(`2 files were not attached — the largest allowed file is ${limit}.`);
  });

  test('reads a replayed attachment by its persisted size, not a live File', () => {
    const rows = replayed([
      { id: 'ok', name: 'ok.jpg', type: 'image/jpeg', size: MAX_ATTACHMENT_BYTES, preview: '' },
      { id: 'big', name: 'big.jpg', type: 'image/jpeg', size: MAX_ATTACHMENT_BYTES + 1, preview: '' },
    ]);
    expect(oversizedAttachments(rows)).toEqual([{ name: 'big.jpg' }]);
    expect(oversizedAttachments([])).toEqual([]);
  });
});
