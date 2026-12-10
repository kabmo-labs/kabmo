/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The prompt viewer's two states: a running child's snapshot, and the honest
 * "not running" sentence instead of an empty panel.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { PromptView } from '@/client/components/workspace/context-panel/PromptView';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;
let nativeFetch: typeof fetch;

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  nativeFetch = globalThis.fetch;
  container = document.body.appendChild(document.createElement('div'));
});

afterEach(() => {
  render(null, container);
  container.remove();
  globalThis.fetch = nativeFetch;
});

afterAll(() => restoreDomGlobals());

function stub(payload: unknown): void {
  globalThis.fetch = (async () => new Response(JSON.stringify(payload), { status: 200 })) as unknown as typeof fetch;
}

async function flush(): Promise<void> {
  const tick = Promise.withResolvers<void>();
  setTimeout(tick.resolve, 0);
  await act(async () => {
    await tick.promise;
  });
}

describe('PromptView', () => {
  test('renders the system prompt and the tool rows from the live snapshot', async () => {
    stub({
      available: true,
      systemPrompt: ['You are a coding agent.'],
      tools: [{ name: 'read', description: 'Read a file', parameters: { type: 'object' } }],
      model: { id: 'm1', name: 'Model One' },
      thinkingLevel: 'high',
      contextUsage: { tokens: 10, contextWindow: 100, percent: 10 },
    });
    await act(async () => {
      render(<PromptView sessionId="s1" refreshKey={0} />, container);
    });
    await flush();
    expect(container.textContent).toContain('You are a coding agent.');
    expect(container.textContent).toContain('read');
    expect(container.textContent).toContain('Tools');
  });

  test('a session with no live child says why instead of showing an empty prompt', async () => {
    stub({ available: false, reason: 'This session is not running.' });
    await act(async () => {
      render(<PromptView sessionId="s1" refreshKey={0} />, container);
    });
    await flush();
    expect(container.textContent).toContain('This session is not running.');
    expect(container.textContent).not.toContain('System prompt');
  });
});