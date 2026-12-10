/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's `!command` shell mode.
 *
 * omp's TUI runs a leading `!` through its bash runtime instead of sending it
 * to the model. Over RPC that is the `bash` command; without this seam the
 * draft reached the model as prose and opened a whole turn around `!ls`
 * (measured on the TUI-only guard's sibling commands).
 *
 * Two rules match the TUI: the command is EXCLUDED from model context, and it
 * never runs while the agent is working (omp's command loop would queue it
 * behind the turn, which reads as a hang).
 */

import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';
import { bashExecutionRow } from '@kabmo-labs/kabmo-omp/messages-map/bash-row';
import { postAgentCommand } from '@/client/hooks/chat/timeline/agent-command';

export interface ShellResult {
  ok: boolean;
  output?: string;
  exitCode?: number;
  error?: string;
}

/** A draft is shell input only when the `!` starts it; `fix the !check` is
 *  prose. A bare `!` is not a command either. */
export function isShellDraft(text: string): boolean {
  const trimmed = text.trimStart();
  return trimmed.startsWith('!') && trimmed.length > 1;
}

export function shellCommandOf(text: string): string {
  return text.trimStart().slice(1).trim();
}

export async function runShellCommand(sessionId: string, command: string): Promise<ShellResult> {
  const answer = await postAgentCommand<{ output?: string; exitCode?: number }>(sessionId, {
    type: 'bash',
    command,
    excludeFromContext: true,
  });
  if (!answer.ok) return { ok: false, error: answer.error ?? 'The shell command failed' };
  const data = answer.data ?? {};
  return {
    ok: (data.exitCode ?? 0) === 0,
    output: data.output ?? '',
    exitCode: data.exitCode,
  };
}

export interface ShellDraftDeps {
  sessionId: string | null;
  isOmpSession: boolean;
  running: boolean;
  hasAttachments: boolean;
  setInputValue: (value: string) => void;
  setLocalMessages: (updater: (previous: ChatMessageData[]) => ChatMessageData[]) => void;
  report: (message: string) => void;
}

/** Run a `!command` draft, or return false when the draft is not one.
 *
 *  `running` covers BOTH flags: the child queues a bash command behind a live
 *  turn, so the draft would look ignored rather than refused. */
export async function dispatchShellDraft(text: string, deps: ShellDraftDeps): Promise<boolean> {
  // A bare bang is a mode switch with no command: answering it locally keeps
  // the draft from reaching the model as a one-character prompt.
  if (text.trim() === '!' && deps.isOmpSession) {
    deps.report('Type a command after !.');
    return true;
  }
  if (!isShellDraft(text) || !deps.isOmpSession) return false;
  if (deps.hasAttachments) {
    deps.report('Remove the attachments before running a shell command.');
    return true;
  }
  if (!deps.sessionId) return true;
  if (deps.running) {
    deps.report('The agent is working — stop it or wait before running a shell command.');
    return true;
  }
  const command = shellCommandOf(text);
  const rowId = `shell-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  deps.setInputValue('');
  deps.setLocalMessages((previous) => [...previous, shellPendingRow(rowId, command)]);
  const result = await runShellCommand(deps.sessionId, command);
  deps.setLocalMessages((previous) => previous.map((message) => (
    message.id === rowId ? shellMessageRow(rowId, command, result) : message
  )));
  return true;
}

/** One local tool row: the same bash card the transcript draws for a model
 *  call, so a shell draft and an agent's shell call are not two designs. */
export function shellPendingRow(id: string, command: string): ChatMessageData {
  return {
    id,
    role: 'ai',
    content: '',
    toolCalls: [
      {
        id: `${id}-call`,
        type: 'bash',
        name: 'bash',
        title: 'Shell',
        command,
        status: 'running',
      },
    ],
  };
}

export function shellMessageRow(id: string, command: string, result: ShellResult): ChatMessageData {
  // The live row and the reloaded `bashExecution` entry are one shape: a
  // transport failure carries no exit code, so its sentence is the output.
  return bashExecutionRow(id, {
    command,
    output: result.output ?? result.error ?? '',
    exitCode: result.exitCode,
    timestamp: Date.now(),
  });
}