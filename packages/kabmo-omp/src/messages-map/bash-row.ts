/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One `bashExecution` entry as the timeline's bash card.
 *
 * omp persists `!command` output as a `bashExecution` message (with
 * `excludeFromContext` when the operator ran it), so the reload path and the
 * live render must agree: the same command, output, exit state and truncation
 * note. A live row is built from the RPC result; a reloaded one from the
 * session file, and both come through here.
 */

import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';

export interface BashExecutionLike {
  command?: unknown;
  output?: unknown;
  exitCode?: unknown;
  cancelled?: unknown;
  truncated?: unknown;
  timestamp?: unknown;
}

export function bashExecutionRow(
  id: string,
  bash: BashExecutionLike,
  entryTimestamp?: string,
): ChatMessageData {
  const command = typeof bash.command === 'string' ? bash.command : '';
  const rawOutput = typeof bash.output === 'string' ? bash.output : '';
  const cancelled = bash.cancelled === true;
  const exitCode = typeof bash.exitCode === 'number' ? bash.exitCode : undefined;
  const truncated = bash.truncated === true && !rawOutput.endsWith('[truncated]');
  const output = truncated
    ? `${rawOutput}${rawOutput && !rawOutput.endsWith('\n') ? '\n' : ''}[truncated]`
    : rawOutput;
  const failed = cancelled || (exitCode !== undefined && exitCode !== 0);
  const startedAt = typeof bash.timestamp === 'number'
    ? bash.timestamp
    : entryTimestamp ? Date.parse(entryTimestamp) : undefined;

  return {
    id,
    role: 'ai',
    content: '',
    ...(typeof startedAt === 'number' && !Number.isNaN(startedAt) ? { startedAt } : {}),
    toolCalls: [
      {
        id: `${id}-call`,
        type: 'bash',
        name: 'bash',
        title: 'Shell',
        command,
        output,
        status: cancelled ? 'aborted' : failed ? 'error' : 'success',
        ...(failed
          ? { error: cancelled ? 'Cancelled' : `Exited with ${exitCode ?? 'an error'}` }
          : {}),
        isError: failed,
      },
    ],
  };
}