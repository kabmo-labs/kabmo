/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What the `tui` head DOES when clicked.
 *
 * The head is the toggle, the bracketed outcome beside it toggles too, and a
 * call with no body stays inert — the last one is the state a `custom` tool
 * reaches, where a click used to open an empty surface. The static line lives
 * in `Tui.test.tsx`; the fixtures in `tui-test-util.ts`.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { act } from 'preact/test-utils';
import {
  beginTuiCase,
  endTuiCase,
  head,
  installTuiDom,
  mount,
  OK_TOOL,
  outcomeSpan,
  restoreTuiDom,
  row,
} from '@/client/components/workspace/chat-timeline/tool-renderers/styles/tui-test-util';
import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';

beforeAll(installTuiDom);
afterAll(restoreTuiDom);
beforeEach(beginTuiCase);
afterEach(endTuiCase);

describe('the tui toggle', () => {
  test('expanding shows the shared body and collapsing hides it', async () => {
    const el = await mount([OK_TOOL]);
    expect(head(el).getAttribute('aria-label')).toBe('Expand Bash — bun test');
    expect(el.querySelector('.code-surface')).toBeNull();

    await act(async () => {
      head(el).click();
    });
    expect(head(el).getAttribute('aria-expanded')).toBe('true');
    expect(head(el).getAttribute('aria-label')).toBe('Collapse Bash — bun test');
    expect(el.querySelector('.code-surface')).not.toBeNull();
    expect(row(el).textContent).toContain('TUI_OUTPUT_TOKEN');

    await act(async () => {
      head(el).click();
    });
    expect(el.querySelector('.code-surface')).toBeNull();
  });

  test('the outcome label toggles like the chevron beside it', async () => {
    const el = await mount([OK_TOOL]);
    expect(el.querySelector('.code-surface')).toBeNull();

    await act(async () => {
      outcomeSpan(el).click();
    });
    expect(head(el).getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('.code-surface')).not.toBeNull();

    await act(async () => {
      outcomeSpan(el).click();
    });
    expect(head(el).getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('.code-surface')).toBeNull();
  });

  test('a call with nothing to expand keeps the outcome label inert', async () => {
    const el = await mount([
      {
        ...OK_TOOL,
        id: 'tui-bodyless',
        type: 'custom',
        name: 'custom-tool',
        output: undefined,
        input: {},
        render: { normalized: true, key: 'custom' },
      } as ToolCallData,
    ]);
    expect(head(el).getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('.code-surface')).toBeNull();
    outcomeSpan(el).click();
    expect(head(el).getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('.code-surface')).toBeNull();
  });

  test('the toggle affordance follows the open state', async () => {
    const el = await mount([OK_TOOL]);
    // `▸` closed, `▾` open — omp's own navigator glyphs.
    expect(row(el).textContent).toContain('▸');
    await act(async () => {
      head(el).click();
    });
    expect(row(el).textContent).toContain('▾');
  });
});
