/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import type { ChatMessageData } from '@/shared/types';
import {
  appendBeforePendingSteers,
  isPendingSteerRow,
  settlePendingSteers,
  stripPendingSteerForPersist,
} from '@/shared/lib/chat/timeline/pending-steer';

const user = (id: string, pending = false): ChatMessageData => ({
  id,
  role: 'user',
  content: id,
  ...(pending ? { pendingSteer: true } : {}),
});
const ai = (id: string): ChatMessageData => ({ id, role: 'ai', content: id });

describe('pending steering row helpers', () => {
  test('a new assistant row appends before trailing pending steering rows', () => {
    const rows = [ai('a1'), user('p1', true), user('p2', true)];
    expect(appendBeforePendingSteers(rows, ai('a2')).map((row) => row.id)).toEqual(['a1', 'a2', 'p1', 'p2']);
  });

  test('with no pending steering rows the new row simply appends', () => {
    const rows = [ai('a1')];
    expect(appendBeforePendingSteers(rows, ai('a2')).map((row) => row.id)).toEqual(['a1', 'a2']);
  });

  test('settling clears only the transient marker and keeps the message', () => {
    const rows = [user('u1'), user('p1', true)];
    const settled = settlePendingSteers(rows);
    expect(settled).toHaveLength(2);
    expect(settled[0]).toBe(rows[0]);
    expect(isPendingSteerRow(settled[1])).toBe(false);
    expect(settled[1]?.content).toBe('p1');
    expect(settled[1]?.id).toBe('p1');
    expect('pendingSteer' in (settled[1] ?? {})).toBe(false);
    // Nothing pending returns the exact same array (no render churn).
    expect(settlePendingSteers(settled)).toBe(settled);
  });

  test('persisted rows never carry the UI-only marker', () => {
    const persisted = stripPendingSteerForPersist([user('u1'), user('p1', true)]);
    expect(persisted[0]).toBeDefined();
    expect('pendingSteer' in (persisted[1] ?? {})).toBe(false);
    expect(JSON.parse(JSON.stringify(persisted[1]))).toEqual({ id: 'p1', role: 'user', content: 'p1' });
  });
});
