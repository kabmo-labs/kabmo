/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The ONE tool classification, pinned against every vocabulary Kabmo meets.
 *
 * This replaces the client-side panel test: the table used to live in the
 * renderer folder, which is what made the client a second classifier. The
 * cases are unchanged — they are the measured adapter vocabularies — but the
 * answer is now the server's `render` family, and a call no rule matches must
 * come back `custom` so the card shows raw JSON instead of a guessed panel.
 */

import { describe, expect, test } from 'bun:test';
import { resolveToolRender, type ToolRenderInput } from './render-key';
import type { ToolRenderKey } from '@kabmo-labs/kabmo-chat/contracts/tool-render';

function key(input: ToolRenderInput): ToolRenderKey {
  return resolveToolRender(input).key;
}

describe('resolveToolRender — canonical omp tools', () => {
  const EXPECTED: Record<string, ToolRenderKey> = {
    read: 'read',
    edit: 'edit',
    write: 'write',
    bash: 'bash',
    eval: 'eval',
    grep: 'grep',
    glob: 'grep',
    search_fs: 'search_fs',
    todo: 'todo',
    task: 'task',
    web_search: 'web_search',
    lsp: 'lsp',
    ast_edit: 'ast_edit',
    resolve: 'resolve',
    reject: 'reject',
    hub: 'proc',
    github: 'github',
    checkpoint: 'checkpoint',
    security_scan: 'security_scan',
    debug: 'debug',
    manage_skill: 'manage_skill',
    context_notes: 'context_notes',
    memory_edit: 'memory_edit',
    goal: 'goal',
    ask: 'ask',
    think: 'think',
    wait: 'wait',
  };

  for (const [name, expected] of Object.entries(EXPECTED)) {
    test(`${name} → ${expected}`, () => {
      expect(key({ name, type: name })).toBe(expected);
      expect(resolveToolRender({ name, type: name }).normalized).toBe(true);
    });
  }
});

describe('resolveToolRender — ACP agent vocabulary', () => {
  test('folds the names opencode reports onto their panels', () => {
    expect(key({ name: 'shell' })).toBe('bash');
    expect(key({ name: 'todowrite' })).toBe('todo');
    expect(key({ name: 'webfetch' })).toBe('web_search');
    expect(key({ name: 'websearch' })).toBe('web_search');
    expect(key({ name: 'subagent' })).toBe('task');
    expect(key({ name: 'patch' })).toBe('edit');
    expect(key({ name: 'apply_patch' })).toBe('edit');
  });

  test('every measured ask spelling is the ask card', () => {
    // omp's own `ask`, opencode's `question`, antigravity/qwen's `ask_question`,
    // claude's `AskUserQuestion`, codex's `request_user_input` (+ its `_async`
    // variant), and the two generic spellings. The card reads the raw name to
    // name the answer channel, so none of these may fold onto a different key.
    for (const name of ['ask', 'ask_question', 'question', 'AskUserQuestion', 'ask_user', 'ask_user_question', 'request_user_input', 'request_user_input_async']) {
      expect(key({ name, kind: 'other' })).toBe('ask');
    }
  });

  test('a bare MCP server name is the MCP panel, not unclassified JSON', () => {
    // opencode strips `mcp__` and prefixes the SERVER name: measured on 2.2.5,
    // the `envsitter` server reports `envsitter_validate`/`envsitter_keys`.
    expect(key({ name: 'envsitter_validate', kind: 'other' })).toBe('mcp');
    expect(key({ name: 'envsitter_keys', kind: 'other' })).toBe('mcp');
  });

  test('folds the names claude-code-acp and codex-acp report', () => {
    expect(key({ name: 'PowerShell' })).toBe('bash');
    expect(key({ name: 'exec_command' })).toBe('bash');
    expect(key({ name: 'run_shell_command' })).toBe('bash');
    expect(key({ name: 'update_plan' })).toBe('todo');
    expect(key({ name: 'Agent' })).toBe('task');
    expect(key({ name: 'view_image' })).toBe('read');
  });

  test('folds the gemini-family file tool names', () => {
    expect(key({ name: 'write_file' })).toBe('write');
    expect(key({ name: 'replace' })).toBe('edit');
    expect(key({ name: 'list_directory' })).toBe('read');
    expect(key({ name: 'read_many_files' })).toBe('read');
    expect(key({ name: 'search_file_content' })).toBe('grep');
    expect(key({ name: 'web_fetch' })).toBe('web_search');
  });

  test('a delegation spelling is a task card, never a file read', () => {
    for (const name of ['spawn_subagent', 'invoke_subagent', 'spawn_agent', 'delegate']) {
      expect(key({ name })).toBe('task');
    }
  });

  test('an adapter kind names the panel when the name does not', () => {
    // The bug this replaces: `kind:"other"` + a title produced `type:"bash"`
    // and NO panel, because the client lookup read only the name.
    expect(key({ kind: 'execute' })).toBe('bash');
    expect(key({ kind: 'search' })).toBe('grep');
    expect(key({ kind: 'delete' })).toBe('edit');
    expect(key({ kind: 'think' })).toBe('think');
    expect(key({ kind: 'fetch' })).toBe('web_search');
    // `switch_mode` names no operation: a plan-mode toggle is not a todo list.
    expect(key({ kind: 'switch_mode' })).toBe('custom');
    // An adapter's own kind keeps its raw value and stays generic.
    expect(key({ kind: 'other', rawKind: 'delegate' })).toBe('custom');
  });

  test('a title-only call still finds its family', () => {
    expect(key({ title: 'Run Command' })).toBe('bash');
    expect(key({ title: 'Editing files' })).toBe('edit');
  });

  test('the agent control plane gets its own panel, never a guessed Bash/Task card', () => {
    // antigravity titles every one `Run <name>` and manage_task contains
    // "task"; the substring rules used to claim a panel and draw an EMPTY
    // Bash/Task card that hid the call's arguments.
    for (const name of ['manage_subagents', 'manage_task', 'define_subagent', 'send_message', 'schedule']) {
      expect(key({ name, title: `Run ${name}`, kind: 'other', input: { Action: 'list' } })).toBe('agent_admin');
    }
    // The one manage_* that is a different panel keeps it.
    expect(key({ name: 'manage_skill' })).toBe('manage_skill');
    // An unmeasured manage_* still has no panel; the JSON fallback shows it.
    expect(key({ name: 'manage_browser', title: 'Run manage_browser', kind: 'other' })).toBe('custom');
  });

  test('an unknown name does not borrow a panel from its title', () => {
    // Display copy is not an identity: a plugin tool titled "Run Command" is
    // still the plugin's tool, and the JSON fallback is the honest body.
    expect(key({ name: 'VendorWidget', title: 'Run Command' })).toBe('custom');
  });

  test('a call that names its server and tool in the arguments is the MCP panel', () => {
    const envelope = {
      ServerName: 'chrome-devtools-mcp',
      ToolName: 'new_page',
      Arguments: { url: 'http://127.0.0.1:8765' },
    };
    expect(key({ name: 'call_mcp_tool', kind: 'execute', input: envelope })).toBe('mcp');
    // A later patch frame may carry the name but no input; the name still wins.
    expect(key({ name: 'call_mcp_tool', kind: 'execute' })).toBe('mcp');
    // The rule reads the SHAPE, not that one adapter name.
    expect(key({ name: 'vendor_mcp', input: { server: 's', tool: 't' } })).toBe('mcp');
  });

  test('codex Code Mode exec is the eval card, its shell slot is not', () => {
    expect(key({ name: 'exec' })).toBe('eval');
    expect(key({ name: 'exec_command' })).toBe('bash');
  });

  test('claude-code extended tools land on their families', () => {
    expect(key({ name: 'Monitor', input: { command: 'ls' } })).toBe('bash');
    expect(key({ name: 'CronCreate', input: { cron: '* * * * *' } })).toBe('agent_admin');
    expect(key({ name: 'CronList' })).toBe('agent_admin');
    expect(key({ name: 'CronDelete', input: { id: 'x' } })).toBe('agent_admin');
    expect(key({ name: 'PushNotification' })).toBe('agent_admin');
    expect(key({ name: 'ListAgents' })).toBe('agent_admin');
    expect(key({ name: 'SendMessage' })).toBe('agent_admin');
    expect(key({ name: 'Skill' })).toBe('manage_skill');
    expect(key({ name: 'SubagentHandback' })).toBe('task');
    expect(key({ name: 'TodoRead' })).toBe('todo');
    expect(key({ name: 'TaskStop' })).toBe('task');
    expect(key({ name: 'TaskOutput' })).toBe('task');
  });

  test('dsh control-plane names do not borrow a panel from a substring', () => {
    expect(key({ name: 'create_goal' })).toBe('goal');
    expect(key({ name: 'get_goal' })).toBe('goal');
    expect(key({ name: 'job_list' })).toBe('proc');
    expect(key({ name: 'job_kill' })).toBe('proc');
    expect(key({ name: 'job_output' })).toBe('proc');
    expect(key({ name: 'list_agents' })).toBe('agent_admin');
    expect(key({ name: 'interrupt_agent' })).toBe('agent_admin');
    expect(key({ name: 'subagent_fork' })).toBe('task');
  });

  test('opencode image generation writes one file', () => {
    expect(key({ name: 'experimental_image_generate', input: { path: 'a.png', prompt: 'draw' } })).toBe('write');
  });

  test('a plan-mode toggle stays unclassified', () => {
    // A plan-mode switch is not a todo list; guessing a panel was the old bug.
    expect(key({ name: 'EnterPlanMode' })).toBe('custom');
    expect(key({ name: 'ExitPlanMode' })).toBe('custom');
  });
});

describe('resolveToolRender — legacy aliases', () => {
  test('folds the MOCK file aliases onto their omp tool', () => {
    expect(key({ name: 'read_file' })).toBe('read');
    expect(key({ name: 'view_file' })).toBe('read');
    expect(key({ name: 'edit_file' })).toBe('edit');
    expect(key({ name: 'create_file' })).toBe('write');
  });

  test('folds the terminal aliases onto bash', () => {
    expect(key({ name: 'terminal' })).toBe('bash');
    expect(key({ name: 'run_command' })).toBe('bash');
  });

  test('folds the memory family onto one panel', () => {
    for (const name of ['retain', 'recall', 'reflect', 'learn']) {
      expect(key({ name })).toBe('memory_edit');
    }
  });
});

describe('resolveToolRender — device, MCP and documentation calls', () => {
  test('names an xd:// device call by the device, not the transport write', () => {
    expect(key({ name: 'write', target: 'xd://lsp', input: { path: 'xd://lsp', content: '{}' } })).toBe('lsp');
  });

  test('a proc:// URL names the process panel whatever the transport', () => {
    expect(key({ name: 'read', target: 'proc://job-1' })).toBe('proc');
    expect(key({ name: 'write', input: { path: 'proc://job-1' } })).toBe('proc');
  });

  test('a read of a tool-documentation URL is a read, both spellings', () => {
    expect(key({ name: 'read', target: 'xd://lsp/topics' })).toBe('read');
    expect(key({ name: 'read', input: { path: 'help://eval/browser' } })).toBe('read');
  });

  test('an mcp__ name is the MCP panel', () => {
    expect(key({ name: 'mcp__sqlite_query' })).toBe('mcp');
  });

  test('a namespaced MCP bash command is the MCP panel', () => {
    expect(key({
      name: 'bash',
      input: { command: 'mcp-codegraph explore "tool renderers" --maxFiles 8' },
      details: {
        toolCommands: [{
          tool: 'mcp__codegraph_explore',
          mode: 'execute',
          exitCode: 0,
          args: { query: 'tool renderers', maxFiles: 8 },
        }],
      },
    })).toBe('mcp');
  });

  test('an MCP tool run through bash is the MCP panel, not a terminal', () => {
    // Measured on omp 19.4.8: the call arrives as `bash` with the MCP command
    // in its arguments and no `toolCommands` record.
    expect(key({ name: 'bash', input: { command: 'mcp__codegraph_explore "q" --maxFiles 8 2>&1 | head -300' } })).toBe('mcp');
    expect(key({ name: 'bash', input: { command: 'cd /repo && mcp__codegraph_explore --help' } })).toBe('mcp');
  });

  test('a shell script that only contains an MCP invocation stays bash', () => {
    expect(key({ name: 'bash', input: { command: 'run() { mcp__bofis_whoami; }; run' } })).toBe('bash');
    expect(key({ name: 'bash', input: { command: 'mcp__x; mcp__y' } })).toBe('bash');
  });
});

describe('resolveToolRender — the unclassified fallback', () => {
  test('an unknown name with no kind is custom, not a guessed panel', () => {
    const render = resolveToolRender({ name: 'VendorWidget', title: 'VendorWidget — ls' });
    expect(render).toEqual({ key: 'custom', normalized: false });
  });

  test('nothing at all is custom', () => {
    expect(resolveToolRender({})).toEqual({ key: 'custom', normalized: false });
  });
});
