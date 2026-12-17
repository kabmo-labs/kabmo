/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Prompt-history records for the non-composer surfaces (Settings and the
 * command palette). The compact `prompts` list stays the composer's recall
 * contract; these callers need ids, timestamps and session names.
 */

import type { PromptHistoryRecord } from '@/shared/types/prompt-history';

export async function fetchPromptHistoryRecords(
  sessionId: string | null = null,
  limit?: number,
): Promise<PromptHistoryRecord[]> {
  const params = new URLSearchParams({ records: '1' });
  if (sessionId && !sessionId.startsWith('new-')) params.set('sessionId', sessionId);
  if (limit !== undefined) params.set('limit', String(limit));
  const response = await fetch(`/api/chat/prompt-history?${params}`);
  const body = (await response.json().catch(() => null)) as { records?: unknown; error?: unknown } | null;
  if (!response.ok) {
    throw new Error(typeof body?.error === 'string' ? body.error : `HTTP ${response.status}`);
  }
  if (!Array.isArray(body?.records)) return [];
  return body.records.filter((entry): entry is PromptHistoryRecord => (
    entry !== null
    && typeof entry === 'object'
    && typeof (entry as PromptHistoryRecord).id === 'number'
    && typeof (entry as PromptHistoryRecord).text === 'string'
    && typeof (entry as PromptHistoryRecord).sessionId === 'string'
    && typeof (entry as PromptHistoryRecord).createdAt === 'number'
  ));
}
