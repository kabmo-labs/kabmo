/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Session state that omp appends as "last one wins" records: the model in
 * force, the thinking level, and the configured selector.
 *
 * These answers sit near EOF, but may predate a bounded tail (a user who chose
 * a model once and then ran a hundred turns). The tail read is therefore an
 * optimization: a miss on an incomplete window falls back to ONE full read.
 *
 * `loadSessionRuntimeState` is the chat loader's entry point: it feeds both
 * pickers from the same tail parse (and the same fallback read) instead of
 * reading the 256 KiB window twice — once per answer.
 */

import { normalizeThinkingLevel } from '@kabmo-labs/kabmo-model-contracts/thinking-levels';
import { parseJsonlLenient } from '@kabmo-labs/kabmo-omp/session-core/jsonl';
import { readJsonlTail } from './jsonl-tail';
import { MAX_SESSION_LOAD_BYTES, STATE_TAIL_BYTES } from './limits';

export interface SessionFileModel {
  provider: string;
  modelId: string;
}

export interface SessionRuntimeState {
  model?: SessionFileModel;
  thinkingLevel?: string;
}

/** The model last recorded by a `model_change` entry (`"provider/model-id"`). */
function pickModel(records: Record<string, unknown>[]): SessionFileModel | undefined {
  let last: SessionFileModel | undefined;
  for (const record of records) {
    if (record?.type !== 'model_change') continue;
    const model = typeof record.model === 'string' ? record.model : undefined;
    if (!model) continue;
    const slash = model.indexOf('/');
    if (slash <= 0 || slash === model.length - 1) continue;
    last = { provider: model.slice(0, slash), modelId: model.slice(slash + 1) };
  }
  return last;
}

/** The concrete thinking level last recorded by a `thinking_level_change`. */
function pickThinkingLevel(records: Record<string, unknown>[]): string | undefined {
  let last: string | undefined;
  for (const record of records) {
    if (record?.type !== 'thinking_level_change') continue;
    last = normalizeThinkingLevel(record.thinkingLevel);
  }
  return last;
}

/** Resolve the model last used by a session from its `model_change` entries. */
export async function loadSessionModel(filePath: string): Promise<SessionFileModel | undefined> {
  return readStateValue(filePath, pickModel);
}

/** Resolve the thinking level last used by a session from its change entries. */
export async function loadSessionThinkingLevel(filePath: string): Promise<string | undefined> {
  return readThinkingSelector(filePath, (record) => normalizeThinkingLevel(record.thinkingLevel));
}

/**
 * The thinking SELECTOR a session is configured with — `auto` when automatic
 * per-turn classification is on, else the concrete level.
 *
 * omp writes both fields on one entry (`thinkingLevel` = the provisional
 * concrete effort, `configured` = the selector) and restores with
 * `parseConfiguredThinkingLevel(configured) ?? parseThinkingLevel(level)`, so a
 * reader that takes `thinkingLevel` alone turns an `auto` session into a pinned
 * one. Anything spawning a child that must classify its turns the way the
 * session does has to read this, not the concrete level.
 */
export async function loadSessionThinkingSelector(filePath: string): Promise<string | undefined> {
  return readThinkingSelector(filePath, (record) =>
    typeof record.configured === 'string' && record.configured
      ? record.configured
      : normalizeThinkingLevel(record.thinkingLevel),
  );
}

/** The model and the thinking level from ONE tail parse (and one fallback). */
export async function loadSessionRuntimeState(filePath: string): Promise<SessionRuntimeState> {
  try {
    const tail = await readJsonlTail(filePath, STATE_TAIL_BYTES, (body) => parseJsonlLenient<Record<string, unknown>>(body));
    let model = pickModel(tail.records);
    let thinkingLevel = pickThinkingLevel(tail.records);
    if ((model === undefined || thinkingLevel === undefined) && !tail.complete) {
      const file = Bun.file(filePath);
      if ((await file.stat()).size > MAX_SESSION_LOAD_BYTES) return { model, thinkingLevel };
      const records = parseJsonlLenient<Record<string, unknown>>(await file.text());
      model = pickModel(records);
      thinkingLevel = pickThinkingLevel(records);
    }
    return { model, thinkingLevel };
  } catch {
    return {};
  }
}

async function readThinkingSelector(
  filePath: string,
  read: (record: Record<string, unknown>) => string,
): Promise<string | undefined> {
  const pick = (records: Record<string, unknown>[]): string | undefined => {
    let last: string | undefined;
    for (const record of records) {
      if (record?.type !== 'thinking_level_change') continue;
      last = read(record);
    }
    return last;
  };
  return readStateValue(filePath, pick);
}

/**
 * One value from a session's "last one wins" state records.
 *
 * A miss on an INCOMPLETE window re-reads the whole file under the same ceiling
 * the transcript reader uses; answering `undefined` there would silently drop
 * the model from the composer.
 */
async function readStateValue<T>(
  filePath: string,
  pick: (records: Record<string, unknown>[]) => T | undefined,
): Promise<T | undefined> {
  try {
    const tail = await readJsonlTail(filePath, STATE_TAIL_BYTES, (body) => parseJsonlLenient<Record<string, unknown>>(body));
    const fromTail = pick(tail.records);
    if (fromTail !== undefined || tail.complete) return fromTail;
    const file = Bun.file(filePath);
    if ((await file.stat()).size > MAX_SESSION_LOAD_BYTES) return undefined;
    return pick(parseJsonlLenient<Record<string, unknown>>(await file.text()));
  } catch {
    return undefined;
  }
}
