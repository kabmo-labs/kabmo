import { describe, expect, test } from 'bun:test';
import entry from './index';
import type { ExtensionCtx, ModeApi, ModeSession } from './session';

describe('command registration', () => {
  test('the /plan alias follows omp 19.8.3 grammar and keeps whitespace', async () => {
    const handlers = new Map<string, (args: string, ctx: ExtensionCtx) => Promise<void> | void>();
    const notices: string[] = [];
    const objectives: string[] = [];
    let plan: { enabled: boolean; planFilePath: string } | undefined;
    const session: ModeSession = {
      getPlanModeState: () => plan,
      setPlanModeState: (state) => {
        plan = state;
      },
      setPlanProposalHandler: () => {},
      getPlanReferencePath: () => 'local://PLAN.md',
      getEnabledToolNames: () => [],
      setActiveToolsByName: async () => {},
      sessionManager: { appendModeChange: () => 'id', getSessionId: () => 's1' },
    };
    const api: ModeApi = {
      appendEntry: () => {},
      sendUserMessage: async (text) => {
        objectives.push(text);
      },
      registerCommand: (name, options) => { handlers.set(name, options.handler); },
      pi: { AgentRegistry: { global: () => ({ list: () => [{ id: 's1', session }] }) } },
    };
    entry(api);
    const ctx: ExtensionCtx = { cwd: '/tmp/mode-alias-test', ui: { notify: (message) => notices.push(message) } };
    const planHandler = handlers.get('plan');
    expect(planHandler).toBeDefined();
    await planHandler!('on', ctx);
    expect(plan?.enabled).toBe(true);
    await planHandler!('off', ctx);
    expect(plan).toBeUndefined();
    await planHandler!('  refactor  the  importer  ', ctx);
    expect(plan?.enabled).toBe(true);
    expect(objectives).toEqual(['refactor  the  importer']);
    const modeHandler = handlers.get('kabmo-mode');
    expect(modeHandler).toBeDefined();
    await modeHandler!('plan on {"objective":"keep  two   spaces"}', ctx);
    expect(objectives).toEqual(['refactor  the  importer', 'keep  two   spaces']);
    expect(notices.length).toBeGreaterThan(0);
  });

  test('registers both the current and the pre-rename mode command', () => {
    const registered: string[] = [];
    const session: ModeSession = {
      getPlanModeState: () => undefined,
      setPlanModeState: () => {},
      getPlanReferencePath: () => 'local://PLAN.md',
      getEnabledToolNames: () => [],
      setActiveToolsByName: async () => {},
      sessionManager: { appendModeChange: () => 'id', getSessionId: () => 's1' },
    };
    const api: ModeApi = {
      appendEntry: () => {},
      sendMessage: () => {},
      registerCommand: (name) => { registered.push(name); },
      pi: { AgentRegistry: { global: () => ({ list: () => [{ id: 's1', session }] }) } },
    };
    entry(api);
    expect(registered).toContain('kabmo-mode');
    expect(registered).toContain('chamber-mode');
  });
});
