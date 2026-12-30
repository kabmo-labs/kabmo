/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Every settings row a pinned omp release added, moved, gated or retired.
 *
 * One table-driven file so a schema regeneration cannot silently drop a panel
 * row or resurrect a key the binary rejects. Each release's measured counts
 * and rationale live in the commit message and the install-pin notes.
 */

import { describe, expect, test } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';
import { absent, checkRows, SKIP } from '@/test-support/schema-rows.test-util';

describe('OMP_SCHEMA release rows', () => {
  test('pins the current schema counts', () => {
    // 19.9.0: 731 settings, 552 panel entries (`omp config list --json`).
    expect(OMP_SCHEMA.source).toBe('@oh-my-pi/pi-coding-agent 10 tabs / 731 settings');
    expect(Object.keys(OMP_SCHEMA.entries)).toHaveLength(552);
  });

  test('18.x rows, defaults and retired keys', () => {
    for (const key of ['title.icons', 'title.generator', 'tui.renderSvg', 'tui.autoGraph', 'task.completionProbe', 'providers.cacheWarming']) {
      expect(OMP_SCHEMA.entries[key], key).toBeDefined();
    }
    checkRows([
      ['tools.restrictedFolders', 'array', 'interaction', 'Approvals', SKIP],
      // 18.15.0
      ['providers.openai-codex.daybreak', 'boolean', 'providers', 'Protocol', SKIP],
      ['task.perCallModel', 'enum', 'tasks', 'Subagents', SKIP],
      ['task.perCallModelAllow', 'array', 'tasks', 'Subagents', SKIP],
      ['title.refreshAfterPrompts', 'number', 'tasks', 'Modes', SKIP],
      // 18.16.0
      ['btw.inject', 'boolean', 'interaction', 'Input', SKIP],
      ['composer.predictionAlternatives', 'boolean', 'interaction', 'Input', SKIP],
      ['hindsight.globalScope', 'boolean', 'memory', 'Hindsight', SKIP],
      // 18.17.0
      ['display.shellVisualization', 'boolean', 'appearance', 'Display', SKIP],
      ['tui.colorfulMarkdown', 'boolean', 'appearance', 'Display', SKIP],
      ['tui.motion', 'enum', 'appearance', 'Display', SKIP],
      ['tui.maxFps', 'number', 'appearance', 'Display', SKIP],
      ['tui.spinnerInterval', 'number', 'appearance', 'Display', SKIP],
      ['extensionRenderers.transcriptPresenters', 'boolean', 'tools', 'Extensions', SKIP],
      ['spotlight.experiment.enabled', 'boolean', 'tools', 'Developer', SKIP],
      ['magicKeywords.chillax', 'boolean', 'interaction', 'Magic Keywords', SKIP],
      ['update.auto', 'boolean', 'interaction', 'Startup & Updates', SKIP],
      ['ovnfs.path', 'string', 'tasks', 'Isolation', SKIP],
      ['task.workerThreads', 'number', 'tasks', 'Subagents', SKIP],
      ['providers.openaiResponsesWebsockets', 'boolean', 'providers', 'Protocol', SKIP],
      // 18.20.3
      ['mnemopi.recallRelevance', 'enum', 'memory', 'Mnemopi', 'off', { condition: 'mnemopiActive', values: ['auto', 'on', 'off'] }],
      ['mnemopi.embeddingQueryPrefix', 'string', 'memory', 'Mnemopi', undefined, { condition: 'mnemopiActive' }],
      ['mnemopi.embeddingInputType', 'boolean', 'memory', 'Mnemopi', false, { condition: 'mnemopiActive' }],
      // 18.21.0
      ['tui.renderEmbeds', 'boolean', 'appearance', 'Display', true],
      // 18.22.0
      ['disassembler.backend', 'enum', 'tools', 'Available Tools', 'auto', { values: ['auto', 'ghidra', 'ida', 'binja', 'none'] }],
      ['disassembler.maxOpen', 'number', 'tools', 'Disassembler', 4],
      ['disassembler.idleCloseSec', 'number', 'tools', 'Disassembler', 900],
      ['ghidra.installDir', 'string', 'tools', 'Ghidra', ''],
      ['ghidra.python', 'string', 'tools', 'Ghidra', ''],
      ['ida.python', 'string', 'tools', 'IDA Pro', ''],
      ['ida.installDir', 'string', 'tools', 'IDA Pro', ''],
      // 18.22.2
      ['live.endpoint', 'string', 'providers', 'Services', undefined],
      ['live.apiKey', 'string', 'providers', 'Services', undefined],
      ['providers.webKeyless', 'boolean', 'providers', 'Services', true],
    ]);

    absent(['task.completionProbeMs', 'ida.enabled', 'task.agentPrewalkAuto']);
    expect(OMP_SCHEMA.entries.textVerbosity?.default).toBe('low');
    expect(OMP_SCHEMA.entries['edit.mode']?.values).toContain('none');
    expect(OMP_SCHEMA.entries['tts.localVoice']?.default).toBe('harper');
    expect(OMP_SCHEMA.entries['tts.localVoice']?.values).toContain('edwin');
    expect(OMP_SCHEMA.entries['tts.localVoice']?.values).not.toContain('af_heart');
    const speedOptions = OMP_SCHEMA.entries['tts.localSpeed']?.ui.options;
    expect(Array.isArray(speedOptions) ? speedOptions.map((option) => option.value) : speedOptions).toEqual([
      '0.8', '0.9', '1', '1.1', '1.2', '1.3',
    ]);
    expect(OMP_SCHEMA.entries['worktree.onExit']?.values).toEqual(['keep', 'ask', 'remove', 'force']);
    expect(OMP_SCHEMA.entries['live.voice']?.type).toBe('string');
    expect(OMP_SCHEMA.entries['live.voice']?.ui.options).toHaveLength(26);
    for (const key of ['live.apiKey', 'mnemopi.embeddingApiKey', 'mnemopi.llmApiKey', 'hindsight.apiToken',
      'dev.perfPush.token']) {
      expect(OMP_SCHEMA.entries[key]?.credential, key).toBe(true);
    }
  });

  test('19.1–19.3 rows, moved values and retired keys', () => {
    checkRows([
      // 19.1.0
      ['tools.commands', 'boolean', 'tools', 'Discovery & MCP', true],
      ['tools.commandDocs', 'enum', 'tools', 'Discovery & MCP', 'catalog'],
      ['mcp.shared', 'boolean', 'tools', 'Discovery & MCP', true],
      ['mcp.idleStopMinutes', 'number', 'tools', 'Discovery & MCP', 5],
      ['pty.notify', 'enum', 'interaction', 'Notifications', 'on'],
      ['edit.magic.model', 'string', 'files', 'Editing', undefined],
      ['binja.installDir', 'string', 'tools', 'Binary Ninja', ''],
      // 19.1.1
      ['computer.takeover', 'enum', 'tools', 'Computer', 'fallback', { values: ['fallback', 'foreground', 'always', 'refuse'] }],
      ['todo.backend', 'string', 'tools', 'Todos', 'native'],
      // 19.2.0
      ['tui.vimShowCommand', 'boolean', 'interaction', 'Input', true],
      ['tui.vimYankToClipboard', 'boolean', 'interaction', 'Input', false],
      ['tui.vimStartMode', 'enum', 'interaction', 'Input', 'insert', { values: ['insert', 'normal'] }],
      // 19.3.0
      ['display.toolActivity', 'enum', 'appearance', 'Display', 'detailed', { values: ['detailed', 'concise', 'hidden'] }],
      ['tui.screen', 'enum', 'appearance', 'Display', 'inline', { values: ['inline', 'fullscreen'] }],
      ['wait.idleTimeout', 'string', 'tools', 'Execution', 'ladder'],
      ['gitlab.enabled', 'boolean', 'tools', 'Available Tools', false],
      ['find.timeoutMs', 'number', 'tools', 'Find', 20000],
      ['compaction.handoffTimeoutSeconds', 'number', 'context', 'Compaction', 0],
    ]);

    absent(['tools.xdev', 'tools.xdevDocs', 'tools.xdevInlineDevices', 'tools.xdevNotices', 'tui.completeScrollback',
      'computer.backgroundFallback', 'bash.reapBackground', 'display.hideToolActivity', 'commands.enableClaudeUser',
      'commands.enableOpencodeUser', 'providers.antigravityEndpoint', 'tools.speculativeExecution.enabled', 'tools.speculativeExecution.maxInFlight']);
    expect(OMP_SCHEMA.entries['edit.mode']?.values).toEqual(expect.arrayContaining(['none', 'magic']));
    expect(OMP_SCHEMA.entries['todo.backend']?.ui.options).toBe('runtime');
    expect(OMP_SCHEMA.entries['eval.tools.enabled']?.default).toBe(false);
    expect(OMP_SCHEMA.entries['task.crossInstance']?.default).toBe(true);
    expect(OMP_SCHEMA.entries['prewalk.auto']?.values).toContain('escalate');
    expect(OMP_SCHEMA.entries['async.printWake']?.default).toBe(true);
    expect(OMP_SCHEMA.entries['tools.commandNotices']?.default).toBe(false);
    expect(OMP_SCHEMA.entries['tui.titleSpinner']?.default).toBe('centered');
    expect(OMP_SCHEMA.entries['tui.titleSpinner']?.values).toContain('centered');
    expect(OMP_SCHEMA.entries['model.toolCallLoopGuard.exemptTools']?.default).toContain('vibe_wait');
    expect(OMP_SCHEMA.entries['providers.fetch']?.values).toEqual(['auto', 'local', 'parallel', 'firecrawl', 'jina']);
    expect(OMP_SCHEMA.entries['snapcompact.shape']?.values).toContain('cjk16-bw');
    expect(OMP_SCHEMA.entries['snapcompact.shape']?.values).not.toContain('silver16-bw');
  });

  test('19.4.0–19.4.4 rows, values and gated LSP rows', () => {
    checkRows([
      // 19.4.0
      ['act.enabled', 'enum', 'tools', 'Available Tools', 'auto', { values: ['auto', 'on', 'off'] }],
      ['composer.providerIcon', 'boolean', 'appearance', 'Composer', false],
      ['tui.codeFrame', 'boolean', 'appearance', 'Display', false],
      // 19.4.1
      ['ssh.multiplexing', 'boolean', 'tools', 'Execution', true],
      ['toolInterceptor.enabled', 'boolean', 'interaction', 'Approvals', false],
      // 19.4.2
      ['images.noAutoResize', 'boolean', 'appearance', 'Images', false],
      ['input.confirmExit', 'enum', 'interaction', 'Input', 'off', { values: ['off', 'double', 'confirm'] }],
      ['prewalk.escalateTimeoutMs', 'number', 'model', 'Prewalk', 1000],
      ['providers.openaiExternalWebAccess', 'boolean', 'providers', 'Services', true],
      // 19.4.3
      ['tui.titlePrefix', 'string', 'appearance', 'Display', ''],
      ['input.confirmClear', 'enum', 'interaction', 'Input', 'off', { values: ['off', 'double', 'confirm'] }],
      ['input.confirmInterrupt', 'boolean', 'interaction', 'Input', false],
      ['thinkingProgressUpdates', 'boolean', 'model', 'Thinking', false],
      ['providers.anthropic.cacheKeepalive', 'boolean', 'model', 'Retry & Fallback', true],
      ['live.sleepPrevention', 'enum', 'providers', 'Services', 'off', { values: ['off', 'idle', 'display'] }],
      ['tools.approvalKeys', 'enum', 'interaction', 'Approvals', 'default', { values: ['default', 'strict'] }],
      ['lsp.projectConfig', 'boolean', 'files', 'LSP', true, { condition: 'lspProjectConfigNotProject' }],
      ['lsp.localBinaries', 'boolean', 'files', 'LSP', true, { condition: 'lspLocalBinariesNotProject' }],
      ['lsp.workspaceDiagnostics', 'boolean', 'files', 'LSP', true, { condition: 'lspWorkspaceDiagnosticsNotProject' }],
      ['task.peerMessaging', 'boolean', 'tasks', 'Subagents', true],
    ]);

    absent(["toolInterceptor.rules", "hindsight.mentalModelMaxTokens", "images.autoResize",
      "launch.ownerNotifications", "eval.envPassthrough.names", "eval.envPassthrough.prefixes",
      "task.maxEffortByModel", "mcp.allowedServers", "mcp.acpServers"]);
    expect(OMP_SCHEMA.entries['task.maxRecursionDepth']?.default).toBe(1);
    expect(OMP_SCHEMA.entries['secrets.enabled']).toMatchObject({ type: 'enum', default: 'auto', values: ['auto', 'on', 'off'] });
  });

  test('19.4.5–19.4.11 rows, defaults and retired keys', () => {
    checkRows([
      // 19.4.5
      ['usage.refreshInterval', 'enum', 'providers', 'Services', '5m', { values: ['30s', '1m', '5m', 'off'] }],
      // 19.4.7
      ['exa.searchMode', 'enum', 'providers', 'Services', 'lite', { values: ['lite', 'full'] }],
      // 19.4.8
      ['input.continueShortcuts', 'array', 'interaction', 'Input', ['.', 'c'], { ordered: undefined, options: ['.', 'c'] }],
      // 19.4.9
      ['task.pendingJobs', 'enum', 'tasks', 'Subagents', 'handoff', { values: ['handoff', 'block'] }],
      // 19.4.10
      ['composer.predictionTimeoutMs', 'number', 'interaction', 'Input', 15000],
      ['compaction.idleMethodOrder', 'array', 'context', 'Compaction', ['spotlight', 'shake'], { ordered: true }],
      ['compaction.spotlightTargetTokens', 'number', 'context', 'Compaction', 64000],
      ['task.maxIdleAgents', 'number', 'tasks', 'Subagents', 16],
      ['browser.relayBrowser', 'enum', 'tools', 'Grep & Browser', 'auto', {
        values: ['auto', 'chrome', 'chrome-beta', 'chrome-dev', 'chrome-canary', 'chromium', 'brave', 'helium'],
      }],
      ['dev.perfSampling', 'boolean', 'tools', 'Developer', false],
      // 19.4.11
      ['display.stepSummaries', 'boolean', 'appearance', 'Display', false, { condition: 'requestUsageShown' }],
    ]);

    absent(['relocateForeignReasoning', 'encourageEdits', 'task.agentMcp', 'autolearn.maxTurns',
      'async.enabled', 'bash.autoBackground.enabled', 'eval.autoBackground.enabled',
      'bash.autoBackground.thresholdMs', 'eval.autoBackground.thresholdMs',
      'hindsight.conversationTags', 'task.agentCacheRetentionOverrides', 'enabledExtensions']);
    expect(OMP_SCHEMA.entries.treeFilterMode?.default).toBe('branches');
    expect(OMP_SCHEMA.entries.treeFilterMode?.values).toContain('branches');
    const methods = OMP_SCHEMA.entries['compaction.methodOrder']?.ui.options;
    expect(Array.isArray(methods) ? methods.map((option) => option.value) : []).toEqual(
      expect.arrayContaining(['spotlight', 'smolscan']),
    );
  });

  test('19.5–19.6 rows, defaults and descriptions', () => {
    checkRows([
      // 19.5.0
      ['providers.anthropic.dumpRefusals', 'boolean', 'providers', 'Privacy', false],
      ['providers.webSearchProviderChoice', 'boolean', 'providers', 'Services', false],
      // 19.6.0
      ['display.usage.enabled', 'boolean', 'appearance', 'Display', true, { label: 'Usage Lines' }],
    ]);

    absent(['mnemopi.denseMinCosine', 'out.enabled', 'display.showTokenUsage', 'display.showTurnTime']);
    expect(OMP_SCHEMA.entries['providers.anthropic.cacheKeepalive']?.default).toBe(true);
    expect(OMP_SCHEMA.entries['compaction.idleEnabled']?.default).toBe(true);
    expect(OMP_SCHEMA.entries['edit.mode']?.default).toBe('sloppy');
    expect(OMP_SCHEMA.entries['edit.mode']?.values).toContain('sloppy');
    expect(OMP_SCHEMA.entries['providers.maxInFlightRequests']?.ui.description).toContain("their auth rule's cap");
    expect(OMP_SCHEMA.entries['browser.enabled']?.ui.description).toContain('headless browser');
    const usageItems = OMP_SCHEMA.entries['display.usage.items'];
    expect(usageItems?.type).toBe('array');
    expect(usageItems?.default).toEqual(['turn.time', 'turn.tokens', 'turn.cost']);
    expect(usageItems?.ui.condition).toBe('usageLinesShown');
    const usageOptions = usageItems?.ui.options;
    expect(usageOptions && Array.isArray(usageOptions) ? usageOptions.map((option) => option.value) : []).toEqual([
      'turn.time', 'turn.tokens', 'turn.cost', 'request.stamp', 'request.delta', 'request.duration', 'request.input', 'request.output', 'request.cache', 'request.ttft', 'request.rate', 'request.cost',
    ]);
    const thinking = OMP_SCHEMA.entries.defaultThinkingLevel;
    expect(thinking?.values).toContain('persistent');
    const persistent = Array.isArray(thinking?.ui.options) ? thinking.ui.options.find((option) => option.value === 'persistent') : undefined;
    expect(persistent).toMatchObject({ label: 'persistent' });
    expect(persistent?.description).toContain('long-running');
    expect(OMP_SCHEMA.entries['task.maxEffort']?.ui.description).toContain('excludes persistent');
    expect(OMP_SCHEMA.entries['extensionHandlers.modeControl']?.ui.description).toContain('precise');
  });

  test('19.7–19.9.0 rows, labels and conditions', () => {
    checkRows([
      // 19.7.0
      ['live.inputDevice', 'string', 'providers', 'Services', SKIP],
      ['live.outputDevice', 'string', 'providers', 'Services', SKIP],
      ['live.echoCancellation', 'boolean', 'providers', 'Services', true],
      ['live.noiseSuppression', 'boolean', 'providers', 'Services', true],
      ['live.autoGain', 'boolean', 'providers', 'Services', true],
      ['composer.bar', 'array', 'appearance', 'Composer', ['mode', 'path', 'git', 'pr', 'collab', 'stream', 'cost'], { ordered: true }],
      ['images.evictionStep', 'number', 'appearance', 'Images', 25, { options: ['0', '10', '25', '50'] }],
      ['context.applyToolChangesImmediately', 'boolean', 'context', 'General', false],
      ['computer.agentCursor', 'boolean', 'tools', 'Computer', true],
      ['providers.geminiStreamToolArguments', 'boolean', 'providers', 'Protocol', false],
      // 19.8.0
      ['providers.deltaTunnel', 'boolean', 'providers', 'Protocol', true, { label: 'Delta Tunnel' }],
      ['spotlight.model', 'string', 'tools', 'Developer', 'whiskers-latest', {
        label: 'Spotlight Model', condition: 'spotlightEnabled', options: ['whiskers-latest', 'whiskers-1.0.0'],
      }],
      // 19.8.1–19.8.3
      ['live.provider', 'enum', 'providers', 'Services', 'auto', { label: 'Live Provider' }],
      ['mcp.namespaceThreshold', 'number', 'tools', 'Discovery & MCP', 12, { label: 'MCP Namespace Threshold' }],
      ['steeringTarget', 'enum', 'interaction', 'Input', 'steer', { label: 'Steering Target' }],
      ['tools.textToolCalls', 'boolean', 'context', 'Experimental', false, {
        label: 'Dangerously Enable In-Band Text Tool Calls', condition: 'textToolCallsNotProject',
      }],
      // 19.8.4
      ['paste.autoFileThreshold', 'number', 'interaction', 'Input', 2000, {
        label: 'Prefer File for Large Pastes', options: ['0', '500', '1000', '2000', '5000'],
      }],
      // 19.8.5–19.8.6
      ['display.requestStatusDelaySeconds', 'number', 'appearance', 'Display', 60,
        { label: 'Request Status Delay', options: ['20', '30', '60', '120', '300'] }],
      ['live.idleStopMinutes', 'number', 'providers', 'Services', 10,
        { label: 'Live Idle Stop', options: ['0', '2', '5', '10', '15', '30', '60'] }],
      ['task.promptCacheFanout', 'boolean', 'tasks', 'Subagents', false, { label: 'Share Subagent Prompt Cache Head' }],
      // 19.8.7–19.8.9
      ['tools.agentCursorStyle', 'enum', 'tools', 'Computer', 'raster', { values: ['raster', 'umbra'], label: 'Agent Cursor Style' }],
      ['task.capEffortAtParent', 'boolean', 'tasks', 'Subagents', true, { label: 'Cap Subagent Effort at Parent' }],
      ['live.model', 'enum', 'providers', 'Services', 'openai/gpt-live-1.1', {
        values: ['openai/gpt-live-1.1', 'xai/grok-voice-3.0'], label: 'Live Model',
      }],
      ['thinkingTitles', 'boolean', 'model', 'Thinking', false, { label: 'Thinking titles instead of summaries' }],
      // 19.8.11–19.8.15
      ['btw.ternActions', 'boolean', 'interaction', 'Input', true, { label: '/btw and Aside Tern Actions' }],
      // 19.9.0
      ['compaction.snapcompactReminder', 'boolean', 'context', 'Compaction', false,
        { label: 'Snapcompact Recovery Reminder' }],
      ['features.yieldToAsk', 'enum', 'interaction', 'Agent', 'auto',
        { label: 'Yield to Ask', values: ['auto', 'on', 'off'] }],
      ['media.enabled', 'boolean', 'tools', 'Available Tools', true, { label: 'Media' }],
    ])
    absent(['provider.appendOnlyContext', 'providers.stencilDeltaTunnel', 'providers.antigravity-cli.conversationSweep',
      'tools.textToolCallModels', 'generate_image.enabled', 'speechgen.enabled']);
    expect(OMP_SCHEMA.entries['tts.localSpeed']?.ui.description).toContain('media.speech.speak');
    expect(OMP_SCHEMA.entries['paste.autoFileThreshold']?.ui.description).toContain('Attach as local file');
    expect(OMP_SCHEMA.entries['btw.inject']?.default).toBe(true);
    expect(OMP_SCHEMA.entries['compaction.methodOrder']?.default).toEqual([
      'remote', 'handoff', 'snapcompact', 'spotlight', 'shake', 'smolscan', 'soft',
    ]);
    expect(OMP_SCHEMA.entries['tools.textToolCalls']?.ui.description).toContain('/text-tools');
    expect(OMP_SCHEMA.entries['tools.intentTracing']).toBeDefined();
    for (const key of ['live.inputDevice', 'live.outputDevice']) {
      expect(OMP_SCHEMA.entries[key]?.ui.options, key).toBe('runtime');
    }
    const voice = OMP_SCHEMA.entries['live.voice'];
    expect(voice?.default).toBe('');
    expect(voice?.ui.description).toContain("ChatGPT account");
    const voiceOptions = voice?.ui.options;
    expect(Array.isArray(voiceOptions) ? voiceOptions.map((option) => option.value) : []).toEqual(
      expect.arrayContaining(['glimmer']),
    );
    expect(Array.isArray(voiceOptions) ? voiceOptions.map((option) => option.value) : []).not.toContain('sol');
    const barOptions = OMP_SCHEMA.entries['composer.bar']?.ui.options;
    const barValues = Array.isArray(barOptions) ? barOptions.map((option) => option.value) : [];
    expect(barValues).toHaveLength(21);
    expect(barValues).toEqual(expect.arrayContaining(['cache_hit', 'session']));
    expect(OMP_SCHEMA.entries.modelRoleStorage?.values).toEqual(['global', 'project', 'session']);
    expect(OMP_SCHEMA.entries['images.evictionStep']?.ui.label).toBe('Image and Audio Eviction Step');
    expect(OMP_SCHEMA.entries['providers.fireworksTier']?.ui.description).toContain('Fireworks Nexus');
    // 19.9.0 dropped the cross-reference: the auto-file threshold now only RE-ORDERS
    // the menu this row opens, so upstream no longer describes it as a second path.
    expect(OMP_SCHEMA.entries['paste.largeMenuThreshold']?.ui.description).not.toContain('paste.autoFileThreshold');
    expect(OMP_SCHEMA.entries['speech.cloud']?.ui.description).toContain('xiaomi-tts');
    expect(OMP_SCHEMA.entries['context.applyToolChangesImmediately']?.ui.description).toContain('/reload');
    expect(OMP_SCHEMA.entries['context.applyToolChangesImmediately']?.ui.description).not.toContain('/refresh');
    const unpaused = OMP_SCHEMA.entries['auth.unpausedProviders']?.ui.options;
    expect(Array.isArray(unpaused) ? unpaused : []).toContainEqual(
      { value: 'yolo-auto', label: 'Yolo-Auto', description: 'Yolo-Auto shut down on 2026-12-18.' },
    );
    // Generated with the clock pinned past every scheduled disable, so a
    // cutover date passing cannot change the committed schema.
    expect(Array.isArray(unpaused) ? unpaused : []).toContainEqual({
      value: 'inception',
      label: 'Inception',
      description: 'Inception shut down the Mercury API after 2026-12-28.',
    });
    expect(OMP_SCHEMA.entries['compaction.spotlightTargetTokens']?.ui.condition).toBe('spotlightEnabled');
    for (const key of ['compaction.methodOrder', 'compaction.idleMethodOrder']) {
      const options = OMP_SCHEMA.entries[key]?.ui.options;
      const spotlight = Array.isArray(options) ? options.find((option) => option.value === 'spotlight') : undefined;
      expect(spotlight?.condition, key).toBe('spotlightEnabled');
    }
  });
});
