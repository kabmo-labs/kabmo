/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Pure run extraction from one omp JSONL transcript.
 *
 * A run starts at a user message and ends before the next one. Tool counts and
 * failures come from the shared message mapper's `toolCalls` (never a string
 * match on output); missing usage fields stay null rather than zero.
 */
import { toChatMessage } from '@kabmo-labs/kabmo-omp/messages-map';
import type { OmpMessageEntry } from '@kabmo-labs/kabmo-omp/contracts/session';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';

export interface ParsedRunRow {
  runIndex: number;
  sessionId: string;
  project: string;
  harness: string;
  provider: string | null;
  model: string | null;
  startedAt: number | null;
  durationMs: number | null;
  outcome: 'finish' | 'error' | 'abort';
  toolCalls: number;
  toolFailures: number;
  tools: Record<string, { calls: number; failures: number }>;
  tokens: number | null;
  costTotal: number | null;
  unpriced: number;
}

interface RawEntry {
  type?: unknown;
  id?: unknown;
  timestamp?: unknown;
  message?: {
    role?: unknown;
    provider?: unknown;
    model?: unknown;
    stopReason?: unknown;
    error?: unknown;
    toolCallId?: unknown;
    isError?: unknown;
    usage?: {
      totalTokens?: unknown;
      input?: unknown;
      output?: unknown;
      cacheRead?: unknown;
      cacheWrite?: unknown;
      cost?: { total?: unknown };
    };
  };
}

function epoch(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

/** Parse all runs in one transcript; a malformed line is skipped. */
export function parseRunsFromTranscript(
  text: string,
  fallbackSessionId: string,
  project: string,
  harness = 'omp-rpc',
): ParsedRunRow[] {
  const lines = text.split(/\r?\n/);
  let headerCwd = project;
  const entries: RawEntry[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let raw: RawEntry;
    try {
      raw = JSON.parse(trimmed) as RawEntry;
    } catch {
      continue;
    }
    if (!raw || typeof raw !== 'object') continue;
    if (raw.type === 'session' && typeof (raw as { cwd?: unknown }).cwd === 'string') {
      headerCwd = (raw as { cwd: string }).cwd;
      continue;
    }
    if (raw.type === 'message') entries.push(raw);
  }

  const runs: ParsedRunRow[] = [];
  let current: ParsedRunRow | null = null;
  let lastAt: number | null = null;
  const toolErrors = new Set<string>();
  for (const raw of entries) {
    if (raw.message?.role === 'toolResult' && raw.message.isError === true && typeof raw.message.toolCallId === 'string') {
      toolErrors.add(raw.message.toolCallId);
    }
  }

  const finishCurrent = () => {
    if (!current) return;
    if (current.startedAt !== null && lastAt !== null) {
      current.durationMs = Math.max(0, lastAt - current.startedAt);
    }
    runs.push(current);
    current = null;
  };

  for (const raw of entries) {
    const role = raw.message?.role;
    const at = epoch(raw.timestamp);
    let mapped: ChatMessageData | null = null;
    try {
      mapped = toChatMessage(raw as unknown as OmpMessageEntry);
    } catch {
      mapped = null;
    }
    if (role === 'user') {
      finishCurrent();
      current = {
        runIndex: runs.length,
        sessionId: fallbackSessionId,
        project: headerCwd,
        harness,
        provider: null,
        model: null,
        startedAt: at,
        durationMs: null,
        outcome: 'finish',
        toolCalls: 0,
        toolFailures: 0,
        tools: {},
        tokens: null,
        costTotal: null,
        unpriced: 0,
      };
      lastAt = at;
      continue;
    }
    if (!current) continue;
    if (at !== null) lastAt = at;
    if (role === 'assistant' && typeof raw.message?.provider === 'string') current.provider = raw.message.provider;
    if (role === 'assistant' && typeof raw.message?.model === 'string') current.model = raw.message.model;
    const stopReason = raw.message?.stopReason;
    if (stopReason === 'aborted') current.outcome = 'abort';
    else if (stopReason === 'error' || stopReason === 'failed' || raw.message?.error || mapped?.error) current.outcome = 'error';
    const usage = raw.message?.usage;
    if (usage && typeof usage === 'object') {
      const input = typeof usage.input === 'number' ? usage.input : 0;
      const output = typeof usage.output === 'number' ? usage.output : 0;
      const cacheRead = typeof usage.cacheRead === 'number' ? usage.cacheRead : 0;
      const cacheWrite = typeof usage.cacheWrite === 'number' ? usage.cacheWrite : 0;
      const total = typeof usage.totalTokens === 'number' ? usage.totalTokens : input + output + cacheRead + cacheWrite;
      if (typeof usage.totalTokens === 'number' || total > 0 || usage.cost) {
        current.tokens = (current.tokens ?? 0) + total;
      }
      const cost = typeof usage.cost?.total === 'number' ? usage.cost.total : undefined;
      if (cost !== undefined || total > 0) {
        if (cost === undefined && total > 0) current.unpriced += 1;
        current.costTotal = (current.costTotal ?? 0) + (cost ?? 0);
      }
    }
    for (const call of mapped?.toolCalls ?? []) {
      const name = call.name || call.title || 'tool';
      const bucket = current.tools[name] ?? { calls: 0, failures: 0 };
      bucket.calls += 1;
      current.toolCalls += 1;
      if (call.isError === true || call.status === 'error' || (call.id !== undefined && toolErrors.has(call.id))) {
        bucket.failures += 1;
        current.toolFailures += 1;
      }
      current.tools[name] = bucket;
    }
  }
  finishCurrent();
  return runs;
}
