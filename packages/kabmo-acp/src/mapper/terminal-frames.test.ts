/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The v2 terminal frames Claude reports a Bash result through.
 *
 * Measured on `claude-agent-acp` 0.113.0: a Bash call's final
 * `tool_call_update` carries `status: "completed"` and NOTHING else. The
 * command's stdout arrives earlier as `terminal_update.output.data` (base64 of
 * the display bytes) and its code as `terminal_update.exitStatus.exitCode`.
 * Dropping those frames left the card blank and every exit code unknown.
 */

import { describe, expect, test } from 'bun:test';
import type { AgentEvent } from '@kabmo-labs/kabmo-omp/contracts/events';
import { AcpFrameMapper } from './frames';

const base64 = (text: string): string => Buffer.from(text, 'utf8').toString('base64');

const openBash = (mapper: AcpFrameMapper, terminalId = 't1', toolCallId = 't1') => {
  mapper.mapUpdate({
    sessionUpdate: 'tool_call_update',
    toolCallId,
    name: 'Bash',
    title: 'Terminal',
    kind: 'execute',
    status: 'pending',
    rawInput: {},
    content: [{ type: 'terminal', terminalId }],
  });
  mapper.mapUpdate({
    sessionUpdate: 'tool_call_update',
    toolCallId,
    rawInput: { command: 'pwd; ls' },
  });
};

const endOf = (frames: AgentEvent[]) => frames.find((frame) => frame.type === 'tool_execution_end');

describe('ACP terminal frames', () => {
  test('terminal output and exit code reach the finished Bash card', () => {
    const mapper = new AcpFrameMapper();
    openBash(mapper);

    const live = mapper.mapUpdate({
      sessionUpdate: 'terminal_update',
      terminalId: 't1',
      output: { data: base64('/work\nfile.txt\n') },
    });
    expect(live[0]).toMatchObject({ type: 'tool_execution_update', output: '/work\nfile.txt\n' });

    mapper.mapUpdate({ sessionUpdate: 'terminal_update', terminalId: 't1', exitStatus: { exitCode: 0 } });
    const end = endOf(mapper.mapUpdate({ sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'completed' }));
    expect(end).toMatchObject({ output: '/work\nfile.txt\n', isError: false, details: { exitCode: 0 } });
  });

  test('a non-zero exit is an error card even when the agent says completed', () => {
    const mapper = new AcpFrameMapper();
    openBash(mapper);
    mapper.mapUpdate({ sessionUpdate: 'terminal_update', terminalId: 't1', output: { data: base64('boom\n') } });
    mapper.mapUpdate({ sessionUpdate: 'terminal_update', terminalId: 't1', exitStatus: { exitCode: 3 } });
    const end = endOf(mapper.mapUpdate({ sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'completed' }));
    expect(end).toMatchObject({ output: 'boom\n', isError: true, details: { exitCode: 3 } });
  });

  test('a terminal id that differs from the tool call id still resolves', () => {
    const mapper = new AcpFrameMapper();
    openBash(mapper, 'term-9', 'call-1');
    const frames = mapper.mapUpdate({
      sessionUpdate: 'terminal_update',
      terminalId: 'term-9',
      output: { data: base64('via association\n') },
    });
    expect(frames[0]).toMatchObject({ toolCallId: 'call-1', output: 'via association\n' });
  });

  test('terminal_output_chunk deltas append to the live output', () => {
    const mapper = new AcpFrameMapper();
    openBash(mapper);
    const first = mapper.mapUpdate({ sessionUpdate: 'terminal_output_chunk', terminalId: 't1', data: base64('one') });
    const second = mapper.mapUpdate({ sessionUpdate: 'terminal_output_chunk', terminalId: 't1', data: base64(' two') });
    expect(first[0]).toMatchObject({ type: 'tool_execution_update', output: 'one' });
    expect(second[0]).toMatchObject({ type: 'tool_execution_update', output: 'one two' });
  });

  test('a terminal snapshot replaces the previous snapshot, not appends', () => {
    const mapper = new AcpFrameMapper();
    openBash(mapper);
    mapper.mapUpdate({ sessionUpdate: 'terminal_update', terminalId: 't1', output: { data: base64('one') } });
    const frames = mapper.mapUpdate({ sessionUpdate: 'terminal_update', terminalId: 't1', output: { data: base64('one\ntwo') } });
    expect(frames[0]).toMatchObject({ output: 'one\ntwo' });
  });

  test('a frame for an unknown terminal emits nothing', () => {
    const mapper = new AcpFrameMapper();
    openBash(mapper);
    expect(mapper.mapUpdate({ sessionUpdate: 'terminal_update', terminalId: 'other', output: { data: base64('x') } })).toEqual([]);
    expect(mapper.mapUpdate({ sessionUpdate: 'terminal_output_chunk', terminalId: 'other', data: base64('x') })).toEqual([]);
  });
});
