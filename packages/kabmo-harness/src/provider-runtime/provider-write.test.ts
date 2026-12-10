/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What a re-add or an edit does to the entry ALREADY in `models.yml`.
 *
 * omp 19.4.2 added per-provider `type` (serving engine/gateway) and `compat`
 * overrides, and both live on the same entry Kabmo writes. A merge that starts
 * from the form's own fields and keeps only a credential whitelist therefore
 * erases them — and a rewrite that turns a model row into `{id}` erases its
 * `contextWindow`/`compat`. These cases pin the merge, not the form.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { removeDir } from '@/test-support/remove-dir';
import { writeProvider } from './provider-write.server';

let home: string;
/** Captured at module load, before any case points HOME at a temp directory. */
const savedHome = Bun.env.HOME;

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'kabmo-provider-write-'));
  Bun.env.HOME = home;
  Bun.env.KABMO_TEST_HOME = home;
});

afterEach(() => {
  delete Bun.env.KABMO_TEST_HOME;
  // `homeDir()` prefers `$HOME` over `os.homedir()`, so a HOME left behind
  // leaks every later suite on the same process to this temp directory —
  // measured on Windows, where `discovery-roots` then compared its expectations
  // against a deleted temp dir.
  if (savedHome === undefined) delete Bun.env.HOME;
  else Bun.env.HOME = savedHome;
  removeDir(home);
});

async function writeModelsYml(body: string): Promise<string> {
  const dir = join(home, '.omp', 'agent');
  const path = join(dir, 'models.yml');
  await Bun.write(path, body);
  return path;
}

const EXISTING = `providers:
  acme:
    name: Acme
    type: vllm
    compat:
      supportsNoneToolChoice: true
    headers:
      X-Tenant: kabmo
    baseUrl: https://old.example/v1
    api: openai-completions
    apiKey: old-key
    models:
      - id: m1
        contextWindow: 9999
        compat:
          reasoningDisableMode: none
`;

/** The written provider entry, after checking the parsed document's shape. */
function writtenEntry(text: string): Record<string, unknown> {
  const doc = Bun.YAML.parse(text);
  const providers = doc && typeof doc === 'object' ? (doc as Record<string, unknown>).providers : undefined;
  const entry = providers && typeof providers === 'object'
    ? (providers as Record<string, unknown>).acme
    : undefined;
  if (!entry || typeof entry !== 'object') throw new Error('models.yml has no acme entry');
  return entry as Record<string, unknown>;
}

describe('writeProvider — models.yml entry merge', () => {
  test('a re-add keeps the keys the form does not model', async () => {
    const path = await writeModelsYml(EXISTING);
    await writeProvider('omp-rpc', {
      id: 'acme',
      name: 'Acme',
      baseUrl: 'https://new.example/v1',
      protocol: 'openai-chat',
      models: ['m1', 'm2'],
    });

    const entry = writtenEntry(await Bun.file(path).text());
    const models = Array.isArray(entry.models) ? entry.models as Array<Record<string, unknown>> : [];
    // Endpoint and model list come from the form.
    expect(entry.baseUrl).toBe('https://new.example/v1');
    expect(models.map((model) => model.id)).toEqual(['m1', 'm2']);
    // The engine override, compatibility block, headers and key survive.
    expect(entry.type).toBe('vllm');
    expect(entry.compat).toEqual({ supportsNoneToolChoice: true });
    expect(entry.headers).toEqual({ 'X-Tenant': 'kabmo' });
    expect(entry.apiKey).toBe('old-key');
    // A surviving model id keeps its own fields; the new id is a plain row.
    expect(models[0].contextWindow).toBe(9999);
    expect(models[0].compat).toEqual({ reasoningDisableMode: 'none' });
    expect(models[1]).toEqual({ id: 'm2' });
  });

  test('a model removed from the draft is removed from the entry', async () => {
    const path = await writeModelsYml(EXISTING);
    await writeProvider('omp-rpc', {
      id: 'acme',
      name: 'Acme',
      baseUrl: 'https://new.example/v1',
      protocol: 'openai-chat',
      models: [],
    });

    const entry = writtenEntry(await Bun.file(path).text());
    expect(entry.models).toEqual([]);
    expect(entry.type).toBe('vllm');
  });
});
