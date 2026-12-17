/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The panel's MCP dialog: one request when opened, and the config it shows.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { PluginIdProvider, configureUiKit, type UiKitServices } from '@kabmo-labs/kabmo-ui';

import { McpDialog } from './mcp-dialog';
import type { McpConfigView } from '../protocol';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'Text', 'Element', 'SVGElement'] as const;
const saved = new Map<string, unknown>();

let container: HTMLElement;
let calls: string[];

const VIEW: McpConfigView = {
  serverName: 'sshfs:files',
  configJson:
    '{\n  "mcpServers": {\n    "sshfs": {\n      "command": "/usr/bin/bun",\n      "args": ["/p/server.js", "--mcp"],\n      "env": {"SSHFS_DATA_DIR": "/data"}\n    }\n  }\n}\n',
  tools: ['sshfs_list', 'sshfs_read'],
};

beforeAll(() => {
  const win = new Window({ url: 'http://localhost/' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!saved.has(key)) saved.set(key, target[key]);
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (saved.has(key)) target[key] = saved.get(key);
    else delete target[key];
  }
});

beforeEach(() => {
  calls = [];
  configureUiKit({
    context: () => ({ sessionId: 's1', workspacePath: '/ws', theme: 'paper' }),
    subscribe: () => () => {},
    callRpc: async (_pluginId: string, method: string) => {
      calls.push(method);
      return { ok: true, value: VIEW };
    },
  } as unknown as UiKitServices);
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
  }
});

async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
  });
}

describe('McpDialog', () => {
  test('opening fetches the config and shows the automatic name, JSON and tools', async () => {
    await act(async () => {
      render(
        h(PluginIdProvider, {
          pluginId: 'sshfs',
          children: h(McpDialog, { open: true, onClose: () => {} }),
        }),
        container,
      );
    });
    await flush();
    expect(calls).toEqual(['mcp_config']);
    expect(container.textContent).toContain('sshfs:files');
    expect(container.textContent).toContain('/usr/bin/bun');
    expect(container.textContent).toContain('sshfs_list, sshfs_read');
  });

  test('a closed dialog renders nothing and makes no request', async () => {
    await act(async () => {
      render(
        h(PluginIdProvider, {
          pluginId: 'sshfs',
          children: h(McpDialog, { open: false, onClose: () => {} }),
        }),
        container,
      );
    });
    expect(calls).toEqual([]);
    expect(container.textContent).toBe('');
  });
});
