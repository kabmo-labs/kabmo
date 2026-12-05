/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * omp 19.4.2 rides a tool call's brief intent in `_meta.intent`, because its
 * ACP title prefers the command or cell text. A client that reads only the
 * title shows the command where the TUI shows what the call is FOR, so the
 * mapper has to prefer `_meta.intent` without dropping the title it enriches.
 */

import { describe, expect, test } from 'bun:test';
import { AcpFrameMapper } from './frames';

const openTail = {
  sessionUpdate: 'tool_call',
  toolCallId: 'c1',
  name: 'read',
  title: 'Reading hello.txt',
  kind: 'read',
  status: 'pending',
  rawInput: { path: 'hello.txt' },
  locations: [{ path: '/tmp/hello.txt' }],
};

describe('acp meta intent', () => {
  test("omp's `_meta.intent` labels a command while its title stays the command", () => {
    const frames = new AcpFrameMapper().mapUpdate({
      ...openTail,
      name: 'bash',
      kind: 'execute',
      title: 'npm test',
      rawInput: { command: 'npm test' },
      _meta: { intent: 'Run the test suite' },
    });
    expect(frames.find((frame) => frame.type === 'tool_execution_start')).toMatchObject({ toolName: 'bash', intent: 'Run the test suite' });
    const block = frames.find((frame) => frame.type === 'message_update')?.message as { content: unknown[] };
    expect(block.content[0]).toMatchObject({ title: 'npm test' });
  });

  test('a blank or absent `_meta.intent` falls back to the title', () => {
    const blank = new AcpFrameMapper().mapUpdate({ ...openTail, _meta: { intent: '   ' } });
    expect(blank.find((frame) => frame.type === 'tool_execution_start')).toMatchObject({ intent: 'Reading hello.txt' });

    const absent = new AcpFrameMapper().mapUpdate(openTail);
    expect(absent.find((frame) => frame.type === 'tool_execution_start')).toMatchObject({ intent: 'Reading hello.txt' });
  });
});
