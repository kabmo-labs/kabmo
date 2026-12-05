/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A send whose prompt assembly outlives a session switch.
 *
 * The composer awaits text attachments and the agent-name cache before it
 * mounts the optimistic turn. Opening another chat in that window used to move
 * BOTH the delivery and the rows with the URL: the prompt ran in the chat the
 * operator had just opened, and its user/placeholder rows landed there with no
 * run behind them. Delivery is now pinned to the captured session id, while the
 * rows and the generating UI stay with the chat that is actually on screen.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import {
  act,
  installDomGlobals,
  makeSendHarness,
  originalFetch,
  restoreDomGlobals,
  stubComposerFetch,
} from '@/client/hooks/chat/timeline/send.test-util';
import type { Attachment, PromptDispatchResult } from '@/shared/types';

beforeAll(() => {
  installDomGlobals();
});
afterAll(() => {
  restoreDomGlobals();
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function textAttachment(text: () => Promise<string>): Attachment {
  return {
    id: 'notes',
    name: 'notes.md',
    sourceName: 'notes.md',
    type: 'text/markdown',
    size: 7,
    file: { name: 'notes.md', type: 'text/markdown', size: 7, text },
  } as unknown as Attachment;
}

describe('executeSend across a session switch', () => {
  beforeEach(() => {
    stubComposerFetch();
  });

  test('keeps delivery in the origin session and leaves the opened chat untouched', async () => {
    const gate = Promise.withResolvers<string>();
    const h = makeSendHarness();
    const send = h.sends.executeSend('hello', [textAttachment(() => gate.promise)], {
      model: { provider: 'p', modelId: 'm', thinkingLevel: 'high', accessMode: 'always-ask' },
    });

    // The operator opens another chat while the prompt is still assembling.
    h.sessionIdRef.current = 'sess-2';
    gate.resolve('# notes');
    let result: PromptDispatchResult | undefined;
    await act(async () => { result = await send; });

    expect(result?.ok).toBe(true);
    // The newly opened chat gets no rows, no placeholder and no spinner.
    expect(h.state.messages).toEqual([]);
    expect(h.deps.aiPlaceholderIdRef.current).toBeNull();
    expect(h.generating).toEqual([]);
    // The prompt, its model snapshot and its thinking level all went to the
    // session the composer belonged to.
    expect(h.agent.calls.promptSessions).toEqual(['sess-1']);
    expect(h.agent.calls.modelSessions).toEqual(['sess-1']);
    expect(h.agent.calls.levelSessions).toEqual(['sess-1']);
    // And the operator's turn was persisted against that same session.
    expect(h.persisted).toHaveLength(1);
    expect(h.persisted[0]?.[0]).toMatchObject({ role: 'user', content: 'hello' });
  });

  test('a send that stays on its screen still mounts the optimistic turn', async () => {
    const h = makeSendHarness();
    await act(async () => {
      await h.sends.executeSend('hello', []);
    });

    expect(h.state.messages.map((m) => m.role)).toEqual(['user', 'ai']);
    expect(h.agent.calls.promptSessions).toEqual(['sess-1']);
    expect(h.generating).toEqual([true]);
  });
});
