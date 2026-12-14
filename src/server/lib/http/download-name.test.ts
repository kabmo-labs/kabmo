/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { downloadDisposition, safeDownloadFileName } from '@/server/lib/http/download-name';

describe('download filename rules', () => {
  test('keeps an ordinary name and its extension', () => {
    expect(safeDownloadFileName('kabmo-pairing-qr.png')).toBe('kabmo-pairing-qr.png');
  });

  test('a path cannot escape the download folder', () => {
    expect(safeDownloadFileName('../../.ssh/authorized_keys')).toBe('authorized_keys');
    expect(safeDownloadFileName('a\\b\\c.txt')).toBe('c.txt');
  });

  test('replaces header-breaking and platform-forbidden characters', () => {
    expect(safeDownloadFileName('notes: draft?.md')).toBe('notes_ draft_.md');
    expect(safeDownloadFileName('a\nb.txt')).toBe('a_b.txt');
    expect(safeDownloadFileName('résumé.pdf')).toBe('r_sum_.pdf');
  });

  test('falls back when nothing usable survives', () => {
    expect(safeDownloadFileName('')).toBe('download');
    expect(safeDownloadFileName('..')).toBe('download');
    expect(safeDownloadFileName('./', 'file')).toBe('file');
  });

  test('the header keeps the disposition type and quoted safe name', () => {
    expect(downloadDisposition('a.txt')).toBe('attachment; filename="a.txt"');
    expect(downloadDisposition('a.txt', 'inline')).toBe('inline; filename="a.txt"');
  });
});
