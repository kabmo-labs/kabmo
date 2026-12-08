/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The MCP panel's two argument surfaces.
 *
 * The legacy `write xd://mcp__…` transport carries the call's arguments as a
 * JSON string in `content`; an ACP `mcp__` call carries the same facts as a
 * structured `rawInput` object. The panel read only `content`, so an ACP MCP
 * call drew its header and result but never the arguments it asked with —
 * measured on opencode 2.2.5, whose bare server names (`envsitter_validate`)
 * now resolve to this panel.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { Mcp } from './Mcp';
import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (nativeGlobals[key] === undefined) delete target[key];
    else target[key] = nativeGlobals[key];
  }
});

async function mount(call: ToolCallData): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(h(Mcp, { tool: call }), container);
  });
  return container;
}

function tool(partial: Partial<ToolCallData>): ToolCallData {
  return {
    id: 'm1',
    type: 'other',
    name: 'mcp__sqlite_query',
    title: 'sqlite_query',
    status: 'success',
    ...partial,
  } as ToolCallData;
}

describe('Mcp panel', () => {
  test('a structured rawInput is drawn per key', async () => {
    const el = await mount(tool({
      name: 'envsitter_validate',
      input: { filePath: '/repo/.env' },
      output: '{"ok":true,"issues":[]}',
    }));
    const text = el.textContent ?? '';
    expect(text).toContain('envsitter_validate');
    expect(text).toContain('filePath');
    expect(text).toContain('/repo/.env');
    expect(text).toContain('ok');
  });

  test('an antigravity call_mcp_tool envelope names its server/tool and draws Arguments', async () => {
    const el = await mount(tool({
      name: 'call_mcp_tool',
      input: {
        ServerName: 'chrome-devtools-mcp',
        ToolName: 'new_page',
        Arguments: { url: 'http://127.0.0.1:8765' },
      },
      output: '{"ok":true}',
    }));
    const text = el.textContent ?? '';
    expect(text).toContain('chrome-devtools-mcp / new_page');
    expect(text).toContain('url');
    expect(text).toContain('http://127.0.0.1:8765');
    // The envelope's own keys are the header, not arguments.
    expect(text).not.toContain('ServerName');
  });

  test('the legacy write xd:// shape still parses its content JSON', async () => {
    const el = await mount(tool({
      type: 'write',
      name: 'write',
      target: 'xd://mcp__codegraph_explore',
      input: { path: 'xd://mcp__codegraph_explore', content: '{"query":"tool renderers"}' },
      output: '{"items":[]}',
    }));
    const text = el.textContent ?? '';
    expect(text).toContain('codegraph_explore');
    expect(text).toContain('query');
    expect(text).toContain('tool renderers');
  });

  test('a bash invocation of an mcp__ command draws the MCP tool and its flags', async () => {
    const el = await mount(tool({
      type: 'bash',
      name: 'bash',
      input: { command: 'mcp__codegraph_explore "tool renderers" --maxFiles 8 2>&1 | head -300', i: 'Exploring' },
      output: '{"items":[]}',
    }));
    const text = el.textContent ?? '';
    expect(text).toContain('codegraph_explore');
    expect(text).toContain('maxFiles');
    expect(text).toContain('tool renderers');
    // The command line was parsed, not dumped: no shell transport in the body.
    expect(text).not.toContain('2>&1');
    expect(text).not.toContain('| head');
  });
});
