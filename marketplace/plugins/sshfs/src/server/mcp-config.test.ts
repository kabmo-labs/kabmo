/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The external-agent config the panel shows.
 *
 * The config must point at the installed bundle and an absolute Bun, because
 * the loader's `.server.js.load-N.mjs` copy is removed on reload and a GUI
 * launch has a minimal PATH where bare `bun` does not resolve.
 */

import { describe, expect, test } from 'bun:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mcpConfigText, mcpConfigView, resolveBunBin, serverEntryPath } from './mcp-config';

const DIST = join(tmpdir(), 'kabmo-sshfs-test', 'dist');
const BUNDLE = join(DIST, 'server.js');

describe('serverEntryPath', () => {
  test('maps the loader copy back to the installed server bundle', () => {
    const loaderUrl = pathToFileURL(join(DIST, '.server.js.load-5.mjs')).href;
    expect(serverEntryPath(loaderUrl)).toBe(BUNDLE);
  });

  test('keeps a normal bundle path unchanged', () => {
    expect(serverEntryPath(pathToFileURL(BUNDLE).href)).toBe(BUNDLE);
  });
});

describe('resolveBunBin', () => {
  test('prefers the running bun executable', () => {
    expect(resolveBunBin('/Users/u/.bun/bin/bun', () => '/ignored')).toBe('/Users/u/.bun/bin/bun');
    expect(resolveBunBin('/Applications/Kabmo.app/Contents/MacOS/kabmo', () => '/Users/u/.bun/bin/bun')).toBe(
      '/Users/u/.bun/bin/bun',
    );
  });

  test('falls back to the literal name only when no bun is found', () => {
    expect(resolveBunBin('/usr/bin/node', () => null)).toBe('bun');
  });
});

describe('mcpConfigText', () => {
  test('writes an absolute command, the server args and the data dir', () => {
    const text = mcpConfigText('/plugins/sshfs/dist/server.js', '/Users/u/.kabmo/sshfs', '/Users/u/.bun/bin/bun');
    const parsed = JSON.parse(text) as {
      mcpServers: Record<string, { command: string; args: string[]; env: Record<string, string> }>;
    };
    expect(parsed.mcpServers.sshfs).toEqual({
      command: '/Users/u/.bun/bin/bun',
      args: ['/plugins/sshfs/dist/server.js', '--mcp'],
      env: { SSHFS_DATA_DIR: '/Users/u/.kabmo/sshfs' },
    });
  });

  test('the view carries the Kabmo session name and tool list', () => {
    const view = mcpConfigView(join('/plugins', 'server.js'), '/data', '/bin/bun', ['sshfs_list', 'sshfs_read']);
    expect(view.serverName).toBe('sshfs:files');
    expect(view.tools).toEqual(['sshfs_list', 'sshfs_read']);
    expect(view.configJson).toContain('"SSHFS_DATA_DIR": "/data"');
  });
});
