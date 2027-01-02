/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The extra RPC verbs: tree, labels, context reset, export and the slow-mode /
 * cache-warming toggles. Every case asserts the wire shape omp 19.4.10 expects,
 * because a renamed field is silently ignored by omp's dispatcher.
 */

import { describe, expect, test } from 'bun:test';

import { dispatchSessionCommand } from '@kabmo-labs/kabmo-omp/rpc-commands/session-commands';
import { makeHarness, rejectionOf } from '@/server/lib/omp/rpc/session-commands-harness';

describe('session tree commands', () => {
  test('get_tree and get_branch_messages pass through and return the answer', async () => {
    const h = makeHarness();
    h.respond((command) => (command.type === 'get_tree' ? { tree: [], leafId: null } : { messages: [] }));
    expect(await dispatchSessionCommand(h.host, { type: 'get_tree' })).toEqual({ tree: [], leafId: null });
    expect(await dispatchSessionCommand(h.host, { type: 'get_branch_messages' })).toEqual({ messages: [] });
    expect(h.calls).toEqual([{ type: 'get_tree' }, { type: 'get_branch_messages' }]);
  });

  test('set_label refuses a missing entry, then forwards an empty label as a clear', async () => {
    const h = makeHarness();
    expect(String(await rejectionOf(dispatchSessionCommand(h.host, { type: 'set_label' })))).toContain(
      'set_label requires an entryId',
    );
    await dispatchSessionCommand(h.host, { type: 'set_label', entryId: 'e1' });
    await dispatchSessionCommand(h.host, { type: 'set_label', entryId: 'e1', label: 'milestone' });
    expect(h.calls).toEqual([
      { type: 'set_label', entryId: 'e1' },
      { type: 'set_label', entryId: 'e1', label: 'milestone' },
    ]);
  });

  test('navigate_tree refuses a live turn before touching the child', async () => {
    const h = makeHarness({ isRunning: () => true });
    expect(String(await rejectionOf(
      dispatchSessionCommand(h.host, { type: 'navigate_tree', entryId: 'e1' }),
    ))).toContain('Cannot navigate the session tree while the agent is working');
    expect(h.calls).toEqual([]);
  });

  test('navigate_tree forwards summary options only when asked', async () => {
    const h = makeHarness();
    h.respond(() => ({ cancelled: false, editorText: 'try again' }));
    expect(await dispatchSessionCommand(h.host, { type: 'navigate_tree', entryId: 'e1' })).toEqual({
      cancelled: false,
      editorText: 'try again',
    });
    await dispatchSessionCommand(h.host, {
      type: 'navigate_tree',
      entryId: 'e2',
      summarize: true,
      customInstructions: 'keep the plan',
    });
    expect(h.calls).toEqual([
      { type: 'navigate_tree', entryId: 'e1' },
      { type: 'navigate_tree', entryId: 'e2', summarize: true, customInstructions: 'keep the plan' },
    ]);
  });

  test('abort_branch_summary is forwarded as its own verb', async () => {
    const h = makeHarness();
    await dispatchSessionCommand(h.host, { type: 'abort_branch_summary' });
    expect(h.calls).toEqual([{ type: 'abort_branch_summary' }]);
  });
});

describe('context and export commands', () => {
  test('clear_context resets the child, not the local transcript', async () => {
    const h = makeHarness();
    await dispatchSessionCommand(h.host, { type: 'clear_context' });
    expect(h.calls).toEqual([{ type: 'clear_context' }]);
  });

  test('handoff forwards custom instructions only when present', async () => {
    const h = makeHarness();
    h.respond(() => ({ summary: 'x' }));
    await dispatchSessionCommand(h.host, { type: 'handoff' });
    await dispatchSessionCommand(h.host, { type: 'handoff', customInstructions: 'ship it' });
    expect(h.calls).toEqual([
      { type: 'handoff' },
      { type: 'handoff', customInstructions: 'ship it' },
    ]);
  });

  test('export_html carries the target path and returns the child answer', async () => {
    const h = makeHarness();
    h.respond(() => ({ path: '/tmp/out.html' }));
    expect(await dispatchSessionCommand(h.host, { type: 'export_html', outputPath: '/tmp/out.html' })).toEqual({
      path: '/tmp/out.html',
    });
    expect(h.calls).toEqual([{ type: 'export_html', outputPath: '/tmp/out.html' }]);
  });
});

describe('session mode commands', () => {
  test('set_slow_mode treats only literal true as enabled', async () => {
    const h = makeHarness();
    h.respond((command) => ({ enabled: command.enabled }));
    expect(await dispatchSessionCommand(h.host, { type: 'set_slow_mode', enabled: 'yes' })).toEqual({
      enabled: false,
      supported: true,
    });
    expect(await dispatchSessionCommand(h.host, { type: 'set_slow_mode', enabled: true })).toEqual({
      enabled: true,
      supported: true,
    });
    expect(h.calls).toEqual([
      { type: 'set_slow_mode', enabled: false },
      { type: 'set_slow_mode', enabled: true },
    ]);
  });

  test('set_cache_warming requires a mode', async () => {
    const h = makeHarness();
    expect(String(await rejectionOf(dispatchSessionCommand(h.host, { type: 'set_cache_warming' })))).toContain(
      'set_cache_warming requires a mode',
    );
    await dispatchSessionCommand(h.host, { type: 'set_cache_warming', mode: 'off' });
    expect(h.calls).toEqual([{ type: 'set_cache_warming', mode: 'off' }]);
  });

  test('set_paused requires a boolean and mirrors the child answer', async () => {
    const h = makeHarness();
    expect(String(await rejectionOf(dispatchSessionCommand(h.host, { type: 'set_paused' })))).toContain(
      'set_paused requires a boolean paused',
    );
    expect(String(await rejectionOf(dispatchSessionCommand(h.host, { type: 'set_paused', paused: 'yes' })))).toContain(
      'set_paused requires a boolean paused',
    );
    h.respond((command) => ({ paused: command.paused }));
    expect(await dispatchSessionCommand(h.host, { type: 'set_paused', paused: true })).toEqual({ paused: true });
    expect(h.host.paused).toBe(true);
    expect(await dispatchSessionCommand(h.host, { type: 'set_paused', paused: false })).toEqual({ paused: false });
    expect(h.host.paused).toBe(false);
    expect(h.calls).toEqual([
      { type: 'set_paused', paused: true },
      { type: 'set_paused', paused: false },
    ]);
  });
});
