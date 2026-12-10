/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The agent tools' refusals.
 *
 * Every case here is a mistake a model can make: an unknown mount, an empty
 * path at the mount root, a delete of the root itself. The refusal must be the
 * tool's own message, because a thrown transport error reads as "the server
 * broke" and the agent stops instead of correcting its call.
 */

import { describe, expect, test } from 'bun:test';

import { TOOLS, toolNamed } from './mcp-tools';
import type { MountManager } from './connection';
import type { ConfigStore } from './store';

const context = {
  store: {} as ConfigStore,
  manager: {} as MountManager,
};

function tool(name: string) {
  const found = toolNamed(name);
  if (!found) throw new Error(`missing tool ${name}`);
  return found;
}

describe('MCP tool table', () => {
  test('names are unique and namespaced', () => {
    const names = TOOLS.map((entry) => entry.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name.startsWith('sshfs_')).toBe(true);
  });

  test('an unknown tool is absent, not an empty stub', () => {
    expect(toolNamed('sshfs_nope')).toBeUndefined();
  });

  test('a missing mount is refused before any connection', async () => {
    await expect(tool('sshfs_ls').run(context, { path: '' })).rejects.toThrow('Mount is required');
  });

  test('refuses to delete the mount root', async () => {
    await expect(tool('sshfs_delete').run(context, { mount: 'prod', path: '' })).rejects.toThrow(
      'refusing to delete the mount root',
    );
  });

  test('refuses a read of the root and a non-text write', async () => {
    await expect(tool('sshfs_read').run(context, { mount: 'prod', path: '' })).rejects.toThrow('file path is required');
    await expect(tool('sshfs_write').run(context, { mount: 'prod', path: 'a.txt', content: 5 })).rejects.toThrow(
      'content must be text',
    );
  });

  test('refuses a relative traversal before a connection is attempted', async () => {
    await expect(tool('sshfs_ls').run(context, { mount: 'prod', path: '../etc' })).rejects.toThrow('traverse');
  });
});
