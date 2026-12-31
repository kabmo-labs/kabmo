/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The ACP command vocabulary the routes send.
 *
 * `session/set_config_option` keys on the selector's own `id`; the CATEGORY is
 * only how the composer classifies it. Sending the category name worked only on
 * agents whose ids happened to match the words "model"/"thinking"/"mode".
 */

import { describe, expect, test } from 'bun:test';
import { dispatchCommand, type AcpCommandHost } from './commands';
import type { AcpConfigOption } from '@kabmo-labs/kabmo-acp/protocol/protocol';

const option = (id: string, category: string, values: string[]): AcpConfigOption => ({
  id,
  category,
  type: 'select',
  currentValue: values[0],
  options: values.map((value) => ({ value })),
});

function host(): AcpCommandHost & { writes: [string, string | boolean][]; accessModes: string[] } {
  const writes: [string, string | boolean][] = [];
  const accessModes: string[] = [];
  return {
    writes,
    accessModes,
    harness: 'claude',
    sessionId: 's1',
    capabilities: {
      configModel: 1, configThinking: 1, configMode: 1, modeValues: ['default', 'plan'],
      loadSession: false, listSessions: false, forkSession: false, deleteSession: false,
      resumeSession: false, closeSession: false, titleSession: false, hasUsage: false, hasPlan: false, steerMode: null,
    },
    configOptions: [
      option('sel-model', 'model', ['p/m', 'p/n']),
      option('sel-think', 'thought_level', ['low', 'high']),
      option('sel-mode', 'mode', ['default', 'plan']),
    ],
    agentCommands: [{ name: 'clear' }],
    startTurn: async () => ({ agentInvoked: true }),
    isAlive: () => true,
    destroyAndWait: async () => {},
    steer: async () => ({}),
    recordUserTurn: () => {},
    cancelTurn: () => {},
    setAccessMode: (mode) => {
      accessModes.push(mode);
    },
    setConfig: async (id, value) => {
      writes.push([id, value]);
      return { configOptions: [] };
    },
    resolvePermission: () => null,
    resolveElicitation: () => false,
    webState: () => ({}),
  };
}

describe('ACP dispatchCommand', () => {
  test('a steer on an agent with no mid-turn channel is held for the next turn', async () => {
    const stub = host();
    const queued: [string, unknown][] = [];
    stub.queueTurnInput = (message, images) => {
      queued.push([message, images]);
    };
    expect(await dispatchCommand(stub, { type: 'steer', message: 'also do this' })).toEqual({ queued: true });
    expect(queued).toEqual([['also do this', undefined]]);
  });

  test('a follow-up on an agent with no mid-turn channel is held too', async () => {
    const stub = host();
    const queued: string[] = [];
    stub.queueTurnInput = (message) => {
      queued.push(message);
    };
    expect(await dispatchCommand(stub, { type: 'follow_up', message: 'then that' })).toEqual({ queued: true });
    expect(queued).toEqual(['then that']);
  });
  test('set_model / set_thinking_level / set_mode write the selector ids', async () => {
    const stub = host();
    await dispatchCommand(stub, { type: 'set_model', provider: 'p', modelId: 'n' });
    await dispatchCommand(stub, { type: 'set_thinking_level', level: 'high' });
    await dispatchCommand(stub, { type: 'set_mode', mode: 'plan' });
    expect(stub.writes).toEqual([
      ['sel-model', 'p/n'],
      ['sel-think', 'high'],
      ['sel-mode', 'plan'],
    ]);
  });

  test('a model the agent does not list is refused, not written', async () => {
    const stub = host();
    await expect(dispatchCommand(stub, { type: 'set_model', provider: 'p', modelId: 'gone' }))
      .rejects.toThrow('Model not offered');
    expect(stub.writes).toEqual([]);
  });

  test('the access tier is adopted before the command runs', async () => {
    const stub = host();
    await dispatchCommand(stub, { type: 'get_state', accessMode: 'yolo' });
    expect(stub.accessModes).toEqual(['yolo']);
  });

  test('get_commands answers the agent’s own list', async () => {
    const stub = host();
    expect(await dispatchCommand(stub, { type: 'get_commands' })).toEqual({ commands: [{ name: 'clear' }] });
  });

  test('set_session_name writes the agent title when the harness advertises title', async () => {
    const stub = host();
    const titles: string[] = [];
    Object.assign(stub, { capabilities: { ...stub.capabilities, titleSession: true } });
    stub.setTitle = async (title) => {
      titles.push(title);
      return { title };
    };
    expect(await dispatchCommand(stub, { type: 'set_session_name', name: '  New title  ' })).toEqual({ name: 'New title' });
    expect(titles).toEqual(['New title']);
  });

  test('set_session_name refuses when the agent advertises no title verb', async () => {
    const stub = host();
    await expect(dispatchCommand(stub, { type: 'set_session_name', name: 'New title' }))
      .rejects.toThrow('claude does not let Kabmo rename its sessions');
  });

  test('set_session_name refuses an empty name', async () => {
    const stub = host();
    Object.assign(stub, { capabilities: { ...stub.capabilities, titleSession: true } });
    await expect(dispatchCommand(stub, { type: 'set_session_name', name: '   ' }))
      .rejects.toThrow('Session name cannot be empty');
  });
});
