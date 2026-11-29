/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The search card must never look like a search that found nothing when the
 * adapter simply did not send the results.
 *
 * Measured on `agy acp` 1.5.3: `search_web` answers the tool call with no
 * `rawOutput`/`content` and puts the citations in its prose, so the panel
 * returned `null` and the card was header-only.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { WebSearch } from '@/client/components/workspace/chat-timeline/tool-renderers/panels/WebSearch';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';

let container: HTMLElement;

beforeAll(() => installDomGlobals(new Window()));
afterAll(() => restoreDomGlobals());
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});
afterEach(() => {
  render(null, container);
  container.remove();
});

function searchTool(partial: Partial<ToolCallData>): ToolCallData {
  return { id: 'w1', type: 'web_search', name: 'search_web', title: '"ACP protocol" on Web', status: 'success', ...partial } as ToolCallData;
}

function paint(tool: ToolCallData): string {
  act(() => { render(h(WebSearch, { tool }), container); });
  return container.textContent ?? '';
}

describe('WebSearch panel', () => {
  test('names a result the adapter did not send', () => {
    const text = paint(searchTool({ input: { query: 'ACP protocol' } }));
    expect(text).toContain('did not include its results');
  });

  test('still lists the results when the report carries them', () => {
    const text = paint(searchTool({
      input: { query: 'ACP protocol' },
      output: JSON.stringify({ results: [{ title: 'Agent Client Protocol', url: 'https://agentclientprotocol.com' }] }),
    }));
    expect(text).toContain('Agent Client Protocol');
    expect(text).not.toContain('did not include its results');
  });
});
