/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The composer's `!command` seam: what counts as a shell draft, and the local
 * bash card a result becomes.
 */

import { describe, expect, test } from 'bun:test';

import { dispatchShellDraft, isShellDraft, shellCommandOf, shellMessageRow, shellPendingRow } from './shell-mode';

describe('isShellDraft', () => {
  test('accepts a leading bang and ignores prose', () => {
    expect(isShellDraft('!ls -la')).toBe(true);
    expect(isShellDraft('   !pwd')).toBe(true);
    expect(isShellDraft('fix the !check')).toBe(false);
    expect(isShellDraft('what does ! do?')).toBe(false);
    expect(isShellDraft('!')).toBe(false);
    expect(isShellDraft('')).toBe(false);
  });
});

describe('shellCommandOf', () => {
  test('drops the bang and surrounding space', () => {
    expect(shellCommandOf('!ls -la')).toBe('ls -la');
    expect(shellCommandOf('   !  pwd  ')).toBe('pwd');
  });
});

describe('shell rows', () => {
  test('a pending row is a running bash call with no output', () => {
    const row = shellPendingRow('s1', 'ls');
    expect(row.toolCalls?.[0]).toMatchObject({ type: 'bash', command: 'ls', status: 'running' });
    expect(row.toolCalls?.[0].output).toBeUndefined();
  });

  test('a completed row carries the output and the error state', () => {
    const ok = shellMessageRow('s1', 'ls', { ok: true, output: 'a.txt\n', exitCode: 0 });
    expect(ok.toolCalls?.[0]).toMatchObject({ status: 'success', output: 'a.txt\n' });
    const failed = shellMessageRow('s2', 'false', { ok: false, exitCode: 1, error: 'Exited with 1' });
    expect(failed.toolCalls?.[0]).toMatchObject({ status: 'error', isError: true });
    expect(failed.toolCalls?.[0].output).toBe('Exited with 1');
  });
});
describe('dispatchShellDraft', () => {
  test('a bare bang is refused locally instead of becoming a prompt', async () => {
    const reported: string[] = [];
    const handled = await dispatchShellDraft('  !  ', {
      sessionId: 's1',
      isOmpSession: true,
      running: false,
      hasAttachments: false,
      setInputValue: () => {},
      setLocalMessages: () => {},
      report: (message) => reported.push(message),
    });
    expect(handled).toBe(true);
    expect(reported).toEqual(['Type a command after !.']);
  });
});
