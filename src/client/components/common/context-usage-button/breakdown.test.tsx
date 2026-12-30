/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The context popover's live half: omp 19.9.0's per-category breakdown and
 * compaction position, read from the running child when the popover opens.
 *
 * The telemetry half is served through the HTTP fallback only (no realtime
 * server): these cases are about what `/api/agent/:id` answers, and a topic
 * would only add a second source for numbers the assertions do not read.
 *
 * Three answers, three drawings:
 *
 * - a child answers both reads → the category rows and "Auto-compact: at N%";
 * - no child (the route's 409 `session_not_running`) → no rows and no error,
 *   while the transcript-derived rows still draw;
 * - any other refusal → omp's own sentence, never a silent empty section.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ContextUsageButton } from '@/client/components/common/context-usage-button';
import { invalidateModelsCache } from '@/shared/lib/models/client';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { SessionContextTelemetry } from '@kabmo-labs/kabmo-app-contracts/context';

const SESSION = 'session-context-breakdown';
const nativeFetch = Bun.fetch;

let container: HTMLElement;
/** What `/api/agent/:id` answers per command `type`; an unset type answers 409. */
let agentCommandAnswer: Record<string, () => unknown>;

let telemetry: SessionContextTelemetry = {
  sessionId: SESSION,
  sessionTitle: 'Breakdown',
  modelId: 'kenari/deepseek-v4-1-flash',
  modelName: 'deepseek-v4-1-flash',
  timestamp: 'today',
  contextUsed: 42_000,
  contextLimit: 100_000,
  contextPercent: 42,
  messagesCount: 4,
  userCount: 1,
  assistantCount: 3,
  totalCost: 0.02,
  costFormatted: '$0.02',
  totals: { total: 1_200_000, input: 12_000, cacheRead: 1_100_000, cacheWrite: 3_000, output: 85_000, reasoning: 4_000 },
  lastMessage: { input: 10, output: 4, reasoning: 0, cacheRead: 2, cacheWrite: 0, cacheHitPercent: 16.6 },
  distribution: { userTokens: 1, userPercent: 25, assistantTokens: 1, assistantPercent: 25, toolTokens: 1, toolPercent: 25, otherTokens: 1, otherPercent: 25 },
  rawMessages: [],
};

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
  }
  (globalThis as unknown as Record<string, unknown>).fetch = nativeFetch;
});

afterAll(() => {
  restoreDomGlobals();
});

function dialog(): HTMLElement | null {
  return document.querySelector('[role="dialog"][aria-label="Context usage"]');
}

async function flush(times = 5): Promise<void> {
  for (let i = 0; i < times; i += 1) await act(async () => {});
}

async function mount(snapshot: SessionContextTelemetry = telemetry): Promise<void> {
  invalidateModelsCache();
  (globalThis as unknown as Record<string, unknown>).fetch = async (input: unknown, init?: { body?: string }) => {
    const url = String(input);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
    if (url.includes('/api/telemetry/context')) return json({ telemetry: snapshot });
    if (url.includes('/api/agent/')) {
      const body: unknown = JSON.parse(init?.body ?? '{}');
      const type = typeof body === 'object' && body !== null && 'type' in body && typeof body.type === 'string'
        ? body.type
        : '';
      const answer = agentCommandAnswer[type];
      return answer
        ? json({ success: true, data: answer() })
        : json({ error: 'Session is not managed by Kabmo', code: 'session_not_running' }, 409);
    }
    return json({});
  };

  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(h(ContextUsageButton, { sessionId: SESSION }), container);
  });
  await flush();
}

async function open(): Promise<void> {
  await act(async () => {
    (container.querySelector('button[aria-label="Context usage"]') as HTMLElement).click();
  });
  await flush();
}

describe('ContextUsageButton live breakdown', () => {
  test('draws the breakdown and the compaction position for a session with a child', async () => {
    agentCommandAnswer = {
      get_context_breakdown: () => ({
        contextWindow: 1_000_000,
        usedTokens: 16_241,
        autoCompactBufferTokens: 310_000,
        freeTokens: 673_759,
        thresholdTokens: 690_000,
        categories: [
          { id: 'system-prompt', label: 'System Prompt', tokens: 9_000 },
          { id: 'tool-output', label: 'Tool Output', tokens: 7_000 },
          { id: 'assistant-thinking', label: 'Assistant Thinking', tokens: 0 },
        ],
      }),
      get_state: () => ({ compactionBoundaries: { thresholdPercent: 69, speculationPercent: null } }),
    };
    await mount();
    await open();
    const panel = dialog();
    expect(panel?.textContent).toContain('Auto-compact:');
    expect(panel?.textContent).toContain('at 69% of the window');
    expect(panel?.textContent).toContain('Free:');
    expect(panel?.textContent).toContain('System Prompt:');
    expect(panel?.textContent).toContain('9K');
    expect(panel?.textContent).toContain('Tool Output:');
    // A category omp counted at zero is a row with nothing to say.
    expect(panel?.textContent).not.toContain('Assistant Thinking:');
  });

  test('draws no breakdown while Kabmo holds no child for the session', async () => {
    agentCommandAnswer = {};
    await mount();
    await open();
    const panel = dialog();
    expect(panel?.textContent).not.toContain('Auto-compact:');
    expect(panel?.textContent).not.toContain('Free:');
    expect(panel?.textContent).not.toContain('Context breakdown unavailable');
    // The transcript-derived half still draws.
    expect(panel?.textContent).toContain('Total tokens:');
  });

  test('reports a refused breakdown read instead of drawing nothing silently', async () => {
    agentCommandAnswer = {};
    await mount();
    // The popover reads only once open, so the refusal is swapped in first.
    (globalThis as unknown as Record<string, unknown>).fetch = async () =>
      new Response(JSON.stringify({ error: 'omp child is restarting' }), { status: 500 });
    await open();
    expect(dialog()?.textContent).toContain('Context breakdown unavailable: omp child is restarting');
  });

  test('marks the cache total as a lower bound when a call omitted its cache-read count', async () => {
    agentCommandAnswer = {};
    const totals = telemetry.totals!;
    await mount({ ...telemetry, totals: { ...totals, cacheRead: 0, cacheReadUnmeasured: true } });
    await open();
    expect(dialog()?.textContent).toContain('≥ 3K (partly unmeasured)');
  });
});
