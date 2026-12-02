/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The assembled composer's Access Control, per harness.
 *
 * `Toolbar.test.ts` pins the chip's own gate; this file pins it through
 * `ChatInput`, which is what a chat actually renders — including the default
 * `showAccess` and the modes slice. The rule: an agent that never sends
 * `session/request_permission` (measured: `jcode`, and `pi-acp` behind
 * `pi`/`omo`) gets no chip, because its three tiers would answer nothing.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ChatInput } from '@/client/components/workspace/chat-timeline/chat-input';
import type { ComposerModes } from '@/client/components/workspace/chat-timeline/chat-input/modes-props';
import { restoreRealtime, silenceRealtime } from '@/test-support/silent-socket';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
const nativeResizeObserver = (globalThis as unknown as Record<string, unknown>).ResizeObserver;

class FakeResizeObserver {
  constructor(private readonly callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
    this.callback([{ contentRect: { width: 900 } }]);
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
  target.ResizeObserver = FakeResizeObserver;
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (nativeGlobals[key] === undefined) delete target[key];
    else target[key] = nativeGlobals[key];
  }
  if (nativeResizeObserver === undefined) delete target.ResizeObserver;
  else target.ResizeObserver = nativeResizeObserver;
});

let container: HTMLElement | null = null;

beforeEach(() => {
  silenceRealtime();
});

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
    container = null;
  }
  restoreRealtime();
});

function modes(): ComposerModes {
  return {
    plan: false,
    goal: false,
    goalOpen: false,
    goalRecord: null,
    goalContinuation: null,
    goalEvaluating: false,
    goalArm: null,
    disarmGoal: () => {},
    pending: false,
    planAvailable: true,
    goalAvailable: true,
    error: null,
    clearError: () => {},
    onTogglePlan: () => {},
    onGoalAction: async () => ({ ok: true }),
  };
}

const accessChip = '[aria-label^="Access control:"]';

/** The composer for `harness`, as every chat renders it (default `showAccess`). */
function input(harness: string) {
  return h(ChatInput, {
    value: '',
    onChange: () => {},
    onSend: () => {},
    isGenerating: false,
    composerModelRef: { current: null },
    variant: 'desktop',
    sessionId: 'access-capability-test',
    accessMode: 'always-ask',
    onAccessModeChange: () => {},
    modes: modes(),
    harness,
  });
}

async function mount(harness: string): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => { render(input(harness), host); });
  container = host;
  return host;
}

describe('composer Access Control capability', () => {
  test('switching the harness removes or restores the chip in place', async () => {
    // The tab strip writes the pick, and the composer re-renders with the new
    // `harness`. The chip has to follow that render: a gate read once at mount
    // would leave a dead control over an agent that never asks.
    const host = document.createElement('div');
    document.body.appendChild(host);
    container = host;
    await act(async () => { render(input('omp-rpc'), host); });
    expect(host.querySelectorAll(accessChip).length).toBe(1);

    await act(async () => { render(input('jcode'), host); });
    expect(host.querySelectorAll(accessChip).length).toBe(0);

    await act(async () => { render(input('claude'), host); });
    expect(host.querySelectorAll(accessChip).length).toBe(1);
  });

  test('a harness that raises approvals keeps the chip', async () => {
    const el = await mount('claude');
    expect(el.querySelectorAll(accessChip).length).toBe(1);
  });

  test('a harness that never asks has no chip at all', async () => {
    for (const harness of ['jcode', 'pi', 'omo']) {
      const el = await mount(harness);
      expect(el.querySelectorAll(accessChip).length, harness).toBe(0);
      render(null, el);
      el.remove();
      container = null;
    }
  });
});
