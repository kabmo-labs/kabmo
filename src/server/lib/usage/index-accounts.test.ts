/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Saved accounts are separate CLI homes. The Token Usage index must fold the
 * SELECTED account and every idle one: before this, only the host
 * `~/.claude` / `~/.codex` was scanned, so a chat that ran on a saved account
 * vanished from the totals while its quota card listed the login.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { removeDir } from '@/test-support/remove-dir';
import { createHarnessAccount, listHarnessAccounts } from '@kabmo-labs/kabmo-harness/account-store';
import { buildTokenUsagePayload } from '@/server/lib/usage/index-query.server';

const dirs: string[] = [];
const saved = {
  data: Bun.env.KABMO_DATA_DIR,
  claude: Bun.env.CLAUDE_CONFIG_DIR,
  codex: Bun.env.CODEX_HOME,
  agent: Bun.env.PI_CODING_AGENT_DIR,
};

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

function claudeLine(timestamp: string, cwd: string, input: number, output: number): string {
  return JSON.stringify({
    type: 'assistant',
    uuid: `uuid-${timestamp}`,
    timestamp,
    cwd,
    message: {
      id: `msg-${timestamp}`,
      model: 'claude-sonnet-4',
      usage: {
        input_tokens: input,
        output_tokens: output,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
      },
    },
  });
}

function codexLines(timestamp: string, cwd: string): string[] {
  return [
    JSON.stringify({ type: 'session_meta', payload: { cwd, model_provider: 'openai' } }),
    JSON.stringify({ type: 'turn_context', payload: { model: 'gpt-6.1-sol' } }),
    JSON.stringify({
      timestamp,
      type: 'event_msg',
      payload: {
        type: 'token_count',
        info: {
          last_token_usage: {
            input_tokens: 100,
            cached_input_tokens: 0,
            output_tokens: 7,
            reasoning_output_tokens: 0,
            total_tokens: 107,
          },
        },
      },
    }),
  ];
}

beforeAll(async () => {
  await isolateDb();
  const data = tempDir('kabmo-usage-accounts-');
  Bun.env.KABMO_DATA_DIR = data;
  Bun.env.CLAUDE_CONFIG_DIR = tempDir('kabmo-host-claude-');
  Bun.env.CODEX_HOME = tempDir('kabmo-host-codex-');
  Bun.env.PI_CODING_AGENT_DIR = tempDir('kabmo-host-omp-');
});

afterAll(async () => {
  if (saved.data === undefined) delete Bun.env.KABMO_DATA_DIR;
  else Bun.env.KABMO_DATA_DIR = saved.data;
  if (saved.claude === undefined) delete Bun.env.CLAUDE_CONFIG_DIR;
  else Bun.env.CLAUDE_CONFIG_DIR = saved.claude;
  if (saved.codex === undefined) delete Bun.env.CODEX_HOME;
  else Bun.env.CODEX_HOME = saved.codex;
  if (saved.agent === undefined) delete Bun.env.PI_CODING_AGENT_DIR;
  else Bun.env.PI_CODING_AGENT_DIR = saved.agent;
  await releaseDb();
  for (const dir of dirs.splice(0)) removeDir(dir);
});

describe('token usage across saved accounts', () => {
  test('folds the selected and idle Claude homes plus the Codex home', async () => {
    const selected = await createHarnessAccount('claude', 'Selected');
    const idle = await createHarnessAccount('claude', 'Idle');
    const codex = await createHarnessAccount('codex', 'Codex work');
    const accounts = await listHarnessAccounts();
    const homeOf = (id: string) => accounts.accounts.find((account) => account.id === id)!.homePath;

    for (const [created, input] of [
      [selected, 10],
      [idle, 20],
    ] as const) {
      const transcript = path.join(homeOf(created.createdId), 'projects', '-account-work', 'chat.jsonl');
      fs.mkdirSync(path.dirname(transcript), { recursive: true });
      fs.writeFileSync(transcript, `${claudeLine('2026-12-10T10:00:00.000Z', '/Users/dev/projects/account-work', input, 5)}\n`);
    }

    const rollout = path.join(
      homeOf(codex.createdId),
      'sessions',
      '2026',
      '12',
      'rollout-2026-12-10T10-00-00-codex.jsonl',
    );
    fs.mkdirSync(path.dirname(rollout), { recursive: true });
    fs.writeFileSync(rollout, `${codexLines('2026-12-10T10:05:00.000Z', '/Users/dev/projects/codex-work').join('\n')}\n`);

    const payload = await buildTokenUsagePayload({
      range: 'all',
      now: new Date(2026, 11, 13, 12).getTime(),
      wait: true,
      force: true,
    });

    const claude = payload.providers.find((provider) => provider.id === 'claude');
    expect(claude?.records).toBe(2);
    expect(claude?.input).toBe(30);
    const openai = payload.providers.find((provider) => provider.id === 'openai');
    expect(openai?.records).toBe(1);
    expect(openai?.tokens).toBe(107);
    expect(payload.totals.records).toBe(3);
  });
});
