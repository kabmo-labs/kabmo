/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * codex-acp 2.12.1's MCP and web-search frames.
 *
 * Measured on the real adapter (ACP v2, 2.12.1): both calls arrive with NO
 * `name`, so the kind alone named them — `execute` became `bash` and `search`
 * became `grep`. The MCP panel and the web-search panel were unreachable, and
 * the MCP result body was empty because codex nests it under `result`.
 *
 * The facts that name them are structured, not prose:
 *  - MCP: `rawInput {server, tool, arguments}` + `_meta.is_mcp_tool_call`, and
 *    the title spellings `mcp.<server>.<tool>`;
 *  - web search: `rawInput.type: "webSearch"`.
 */

import { describe, expect, test } from 'bun:test';
import { AcpFrameMapper } from './frames';
import { normalizeAgentEvent } from '@/server/lib/chat/normalize-tools.server';
import { parseMessageBlocks, toToolCallData } from '@kabmo-labs/kabmo-omp/session-parse/parse-message-blocks';
import { toolPanelKind } from '@/client/components/workspace/chat-timeline/tool-renderers/registry';

/** The panel the pipeline gives a frame's first call: mapper → server
 *  normalizer → parser → client lookup. */
function panelOf(frames: readonly Record<string, unknown>[]): string | null {
  const update = frames.find((frame) => frame.type === 'message_update');
  if (!update) return null;
  const normalized = normalizeAgentEvent(update as { type: string; [key: string]: unknown });
  const message = normalized.message as { content?: unknown } | undefined;
  const call = parseMessageBlocks(message?.content).toolCalls[0];
  return call ? toolPanelKind(toToolCallData(call, { streaming: true })) : null;
}

const mcpOpen = {
  sessionUpdate: 'tool_call_update',
  toolCallId: 'exec-pets',
  kind: 'execute',
  title: 'mcp.codex_apps.pets.list_pets',
  status: 'in_progress',
  rawInput: { server: 'codex_apps', tool: 'pets.list_pets', arguments: { limit: 1 } },
  _meta: { is_mcp_tool_call: true },
};

describe('codex-acp MCP calls', () => {
  test('the call is named mcp__<server>_<tool> and lands on the MCP panel', () => {
    const frames = new AcpFrameMapper().mapUpdate(mcpOpen);
    expect(frames.find((frame) => frame.type === 'tool_execution_start'))
      .toMatchObject({ toolName: 'mcp__codex_apps_pets.list_pets' });
    const block = frames.find((frame) => frame.type === 'message_update')?.message as { content: unknown[] };
    expect(block.content).toContainEqual(expect.objectContaining({
      type: 'toolCall',
      name: 'mcp__codex_apps_pets.list_pets',
      arguments: { server: 'codex_apps', tool: 'pets.list_pets', arguments: { limit: 1 } },
    }));
    expect(panelOf(frames)).toBe('mcp');
  });

  test('the title alone still names it when _meta is absent', () => {
    const frames = new AcpFrameMapper().mapUpdate({
      ...mcpOpen,
      toolCallId: 'exec-title',
      _meta: undefined,
    });
    expect(panelOf(frames)).toBe('mcp');
  });

  test('a nested result is the card body', () => {
    const mapper = new AcpFrameMapper();
    mapper.mapUpdate(mcpOpen);
    const frames = mapper.mapUpdate({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'exec-pets',
      status: 'completed',
      rawOutput: {
        result: {
          content: [{ type: 'text', text: '{"pets":[{"id":"codex"}]}' }],
          structuredContent: { pets: [{ id: 'codex' }] },
          _meta: null,
        },
        error: null,
      },
    });
    expect(frames.find((frame) => frame.type === 'tool_execution_end')).toMatchObject({
      output: '{"pets":[{"id":"codex"}]}',
      isError: false,
    });
  });

  test('a failed connector call shows the nested error, not an empty card', () => {
    const mapper = new AcpFrameMapper();
    mapper.mapUpdate(mcpOpen);
    const frames = mapper.mapUpdate({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'exec-pets',
      status: 'failed',
      rawOutput: {
        result: {
          content: [],
          structuredContent: { error: 'String shorter than minLength 1', error_code: 'INVALID_ARGUMENT' },
          _meta: null,
        },
        error: null,
      },
    });
    expect(frames.find((frame) => frame.type === 'tool_execution_end')).toMatchObject({
      output: 'String shorter than minLength 1',
      isError: true,
    });
  });

  test('an ordinary shell call keeps the title-as-command fallback', () => {
    const frames = new AcpFrameMapper().mapUpdate({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'exec-shell',
      kind: 'execute',
      title: 'pwd && rg --files',
      status: 'in_progress',
      rawInput: { cwd: '/work' },
    });
    const block = frames.find((frame) => frame.type === 'message_update')?.message as { content: unknown[] };
    expect(block.content).toContainEqual(expect.objectContaining({
      type: 'toolCall',
      name: 'bash',
      arguments: { cwd: '/work', command: 'pwd && rg --files' },
    }));
  });
});

describe('codex-acp web search', () => {
  test('rawInput.type names the call web_search, not grep', () => {
    const frames = new AcpFrameMapper().mapUpdate({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'exec-web',
      kind: 'search',
      title: 'Web search',
      status: 'in_progress',
      rawInput: { type: 'webSearch', id: 'exec-web', query: 'ACP protocol', action: null },
    });
    expect(frames.find((frame) => frame.type === 'tool_execution_start'))
      .toMatchObject({ toolName: 'web_search' });
    expect(panelOf(frames)).toBe('web_search');
  });
});

describe('codex-acp edits', () => {
  test('a git_patch diff block keeps the card diff and path', () => {
    const mapper = new AcpFrameMapper();
    const opened = mapper.mapUpdate({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'exec-edit',
      kind: 'edit',
      title: 'Editing files',
      status: 'in_progress',
      content: [{
        type: 'diff',
        changes: [{ operation: 'add', path: '/work/proof.txt' }],
        patch: {
          format: 'git_patch',
          text: 'diff --git a/proof.txt b/proof.txt\n--- /dev/null\n+++ b/proof.txt\n@@ -0,0 +1 @@\n+hello\n',
        },
        _meta: { kind: 'add' },
      }],
    });
    expect(panelOf(opened)).toBe('edit');
    expect(mapper.mapUpdate({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'exec-edit',
      status: 'completed',
    }).find((frame) => frame.type === 'tool_execution_end')).toMatchObject({
      toolName: 'edit',
      isError: false,
      details: {
        path: '/work/proof.txt',
        diff: expect.stringContaining('+hello'),
      },
    });
  });
});
