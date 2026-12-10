/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The persisted `bashExecution` row: one card for a live `!command` and for
 * the same entry read back from disk.
 */

import { describe, expect, test } from 'bun:test';
import { bashExecutionRow } from './bash-row';

describe('bashExecutionRow', () => {
  test('maps a successful command to a bash tool card', () => {
    const row = bashExecutionRow('e1', {
      command: 'echo hi',
      output: 'hi\n',
      exitCode: 0,
      timestamp: 1_700_000_000_000,
    }, '2026-12-10T05:00:00.000Z');
    expect(row.role).toBe('ai');
    expect(row.startedAt).toBe(1_700_000_000_000);
    expect(row.toolCalls?.[0]).toMatchObject({
      type: 'bash',
      command: 'echo hi',
      output: 'hi\n',
      status: 'success',
      isError: false,
    });
  });

  test('a non-zero exit is an error with the exit code', () => {
    const row = bashExecutionRow('e2', { command: 'false', output: '', exitCode: 2 });
    expect(row.toolCalls?.[0]).toMatchObject({ status: 'error', isError: true, error: 'Exited with 2' });
  });

  test('a cancelled command is aborted, not an exit failure', () => {
    const row = bashExecutionRow('e3', { command: 'sleep 9', output: 'partial', cancelled: true });
    expect(row.toolCalls?.[0]).toMatchObject({ status: 'aborted', isError: true, error: 'Cancelled' });
  });

  test('a truncated result says so once', () => {
    const row = bashExecutionRow('e4', { command: 'yes', output: 'y\ny\n', exitCode: 0, truncated: true });
    expect(row.toolCalls?.[0].output).toBe('y\ny\n[truncated]');
    const already = bashExecutionRow('e5', { command: 'yes', output: 'y\n[truncated]', exitCode: 0, truncated: true });
    expect(already.toolCalls?.[0].output).toBe('y\n[truncated]');
  });
});