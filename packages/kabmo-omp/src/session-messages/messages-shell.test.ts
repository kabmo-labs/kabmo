/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * A `!command` run is persisted as a `bashExecution` message. Reloading must
 * show the same bash card, not an empty assistant row — the shell output is
 * excluded from the model context, not from the transcript.
 */

import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'fs';
import { join } from 'path';

import { loadSessionMessages } from './messages';

const tempDirs: string[] = [];

async function writeSession(lines: unknown[]): Promise<string> {
  const dir = await fs.promises.mkdtemp('omp-messages-shell-');
  tempDirs.push(dir);
  const file = join(dir, 'session.jsonl');
  await Bun.write(file, `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`);
  return file;
}

afterAll(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

describe('loadSessionMessages bashExecution', () => {
  test('renders a persisted shell command as a bash tool row', async () => {
    const file = await writeSession([
      {
        type: 'message',
        id: 'b1',
        timestamp: '2026-12-10T05:00:00.000Z',
        message: {
          role: 'bashExecution',
          command: 'echo hello',
          output: 'hello\n',
          exitCode: 0,
          cancelled: false,
          truncated: false,
          timestamp: 1_700_000_000_000,
        },
      },
    ]);

    const messages = await loadSessionMessages(file);
    expect(messages).toHaveLength(1);
    expect(messages[0].role).toBe('ai');
    expect(messages[0].toolCalls?.[0]).toMatchObject({
      type: 'bash',
      command: 'echo hello',
      output: 'hello\n',
      status: 'success',
    });
  });
});