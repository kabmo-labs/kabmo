/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The pending steering row's lifecycle in the stream callbacks:
 *  - omp's user echo replaces the optimistic row in place (below the assistant
 *    segment that was streaming when the steer went out);
 *  - a new assistant segment opens ABOVE the still-pending row;
 *  - `agent_end` settles a row omp never echoed, so the spinner cannot outlive
 *    its run.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { SetStateAction } from 'preact/compat';
import type { ChatMessageData } from '@/shared/types';
import {
  createOmpAgentCallbacks,
  type OmpAgentCallbacksDeps,
} from '@/shared/lib/chat/timeline/omp-callbacks';
import { disposeStreamingCoalescer } from '@/shared/lib/chat/timeline/stream-coalescer';

const realRaf = globalThis.requestAnimationFrame;
const realCancelRaf = globalThis.cancelAnimationFrame;
let frames: Array<(() => void) | null> = [];

const drainFrames = () => {
  const queued = frames;
  frames = [];
  for (const fn of queued) fn?.();
};

beforeEach(() => {
  frames = [];
  (globalThis as Record<string, unknown>).requestAnimationFrame = (cb: () => void) => {
    frames.push(cb);
    return frames.length;
  };
  (globalThis as Record<string, unknown>).cancelAnimationFrame = (handle: number) => {
    frames[handle - 1] = null;
  };
});

afterEach(() => {
  disposeStreamingCoalescer();
  (globalThis as Record<string, unknown>).requestAnimationFrame = realRaf;
  (globalThis as Record<string, unknown>).cancelAnimationFrame = realCancelRaf;
});

function harness(initial: ChatMessageData[]) {
  let messages = initial;
  const optimisticUserIdRef = { current: null as string | null };
  const pendingUserDisplaysRef = { current: [] as { sent: string; display: string }[] };
  const aiPlaceholderIdRef = { current: null as string | null };
  const setLocalMessages = (update: SetStateAction<ChatMessageData[]>) => {
    messages = typeof update === 'function'
      ? (update as (prev: ChatMessageData[]) => ChatMessageData[])(messages)
      : update;
  };
  const deps: OmpAgentCallbacksDeps = {
    setGenerating: () => {},
    setGeneratingVerb: () => {},
    activityRef: { current: '' },
    scrollToBottom: () => {},
    adoptedSessionIdRef: { current: null },
    sessionIdRef: { current: 'sess-1' },
    metaRefreshedRef: { current: null },
    refreshSessionMeta: () => {},
    setLocalMessages,
    aiPlaceholderIdRef,
    optimisticUserIdRef,
    pendingUserDisplaysRef,
    persistMessages: () => {},
    abortControllerRef: { current: null },
    appSettings: {},
    enqueueExtensionDialog: () => {},
    withdrawExtensionDialog: () => {},
    reloadMessages: () => {},
    needsReloadRef: { current: false },
  };
  return {
    callbacks: createOmpAgentCallbacks(deps),
    get messages() { return messages; },
  };
}

const streamingAssistant: ChatMessageData = { id: 'a1', role: 'ai', content: 'working' };
const pendingSteer: ChatMessageData = {
  id: 'p1',
  role: 'user',
  content: 'steer me',
  pendingSteer: true,
};

describe('pending steering rows in omp callbacks', () => {
  test("omp's echo reconciles the pending row in place below the streaming assistant", () => {
    const h = harness([
      { id: 'u1', role: 'user', content: 'first' },
      streamingAssistant,
      pendingSteer,
    ]);
    h.callbacks.onMessageUpdate?.({ id: 'omp-u2', role: 'user', content: 'steer me' });
    drainFrames();

    expect(h.messages.map((row) => row.id)).toEqual(['u1', 'a1', 'omp-u2']);
    const echoed = h.messages[2];
    expect(echoed?.content).toBe('steer me');
    expect(echoed?.pendingSteer).toBeUndefined();
  });

  test('a new assistant segment opens above the pending steering row', () => {
    const h = harness([
      { id: 'u1', role: 'user', content: 'first' },
      streamingAssistant,
      pendingSteer,
    ]);
    h.callbacks.onMessageUpdate?.({ id: 'a2', role: 'ai', content: 'more' });
    drainFrames();

    expect(h.messages.map((row) => row.id)).toEqual(['u1', 'a1', 'a2', 'p1']);
    expect(h.messages[3]?.pendingSteer).toBe(true);
  });

  test('agent_end settles a row that was never echoed', () => {
    const h = harness([
      { id: 'u1', role: 'user', content: 'first' },
      streamingAssistant,
      pendingSteer,
    ]);
    h.callbacks.onAgentEnd?.({});

    expect(h.messages.map((row) => row.id)).toEqual(['u1', 'a1', 'p1']);
    expect(h.messages[2]?.pendingSteer).toBeUndefined();
  });
});
