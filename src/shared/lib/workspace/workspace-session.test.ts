/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The workspace session id's shape is the boundary between a chat and a
 * folder's panel scope. A false positive would make a real session render as a
 * panel workspace; a false negative would put a `workspace-…` row in the
 * sidebar and fetch a transcript for it.
 */

import { describe, expect, test } from 'bun:test';

import {
  isWorkspaceSessionId,
  workspaceFolderIdFromSessionId,
  workspaceSessionId,
} from '@/shared/lib/workspace/workspace-session';

describe('workspaceSessionId', () => {
  test('round-trips numeric and string folder ids', () => {
    expect(workspaceSessionId(7)).toBe('workspace-7');
    expect(workspaceSessionId('7')).toBe('workspace-7');
    expect(workspaceFolderIdFromSessionId('workspace-7')).toBe('7');
  });

  test('real session ids are not workspace ids', () => {
    for (const id of ['1', '42', '0193a0f0-0000-7000-8000-000000000000', 'new-1761000000000', 'workspace-', null, undefined]) {
      expect(isWorkspaceSessionId(id)).toBe(false);
      expect(workspaceFolderIdFromSessionId(id)).toBeNull();
    }
  });
});
