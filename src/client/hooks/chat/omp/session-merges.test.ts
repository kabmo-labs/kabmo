/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import type { WorkspaceFolderData } from '@/shared/types';
import type { SidebarStatusPayload } from '@kabmo-labs/kabmo-app-contracts/realtime';
import { mergeStatus } from './session-merges';

function folders(): WorkspaceFolderData[] {
  return [
    {
      id: 1,
      name: 'one',
      isExpanded: true,
      hasMore: false,
      totalSessions: 2,
      sessions: [
        { id: 'a', folder_id: 1, title: 'A' },
        { id: 'b', folder_id: 1, title: 'B' },
      ],
    },
    {
      id: 2,
      name: 'two',
      isExpanded: true,
      hasMore: false,
      totalSessions: 1,
      sessions: [{ id: 'c', folder_id: 2, title: 'C' }],
    },
  ];
}

describe('mergeStatus', () => {
  test('a null payload returns the same array', () => {
    const input = folders();
    expect(mergeStatus(input, null)).toBe(input);
  });

  test('a payload that changes nothing keeps every object', () => {
    const input = folders();
    const status: SidebarStatusPayload = { a: { streamStatus: undefined } };
    const merged = mergeStatus(input, status);

    expect(merged).toBe(input);
    expect(merged[0]).toBe(input[0]);
    expect(merged[0]!.sessions?.[0]).toBe(input[0]!.sessions?.[0]);
  });

  test('only the row that moved is cloned', () => {
    const input = folders();
    const merged = mergeStatus(input, { a: { streamStatus: 'stream' } });

    expect(merged).not.toBe(input);
    expect(merged[0]).not.toBe(input[0]);
    expect(merged[0]!.sessions?.[0]).not.toBe(input[0]!.sessions?.[0]);
    expect(merged[0]!.sessions?.[0]?.streamStatus).toBe('stream');
    // The untouched row and folder keep their identity.
    expect(merged[0]!.sessions?.[1]).toBe(input[0]!.sessions?.[1]);
    expect(merged[1]).toBe(input[1]);
  });

  test('an equal run model does not clone, a different one does', () => {
    const input = folders();
    input[0]!.sessions![0]!.runModel = { provider: 'kenari', modelId: 'gpt-5' };

    expect(mergeStatus(input, { a: { runModel: { provider: 'kenari', modelId: 'gpt-5' } } })).toBe(input);

    const moved = mergeStatus(input, { a: { runModel: { provider: 'kenari', modelId: 'other' } } });
    expect(moved).not.toBe(input);
    expect(moved[0]!.sessions?.[0]?.runModel).toEqual({ provider: 'kenari', modelId: 'other' });
  });
});
