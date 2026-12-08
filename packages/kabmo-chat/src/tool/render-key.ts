/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The ONE classification of a tool call into a renderer family.
 *
 * What was wrong: the client decided the panel from `tool.name` (with a closed
 * alias table), while `type` was inferred separately from the same name, and
 * the ACP producer decided it a third time from `kind`. The three answers could
 * disagree — a `kind:"other"` call carrying a title produced `type:"bash"` and
 * no panel, because the panel lookup never read `type`. The same logical shell
 * call therefore drew a Bash card on one harness and a generic Input/Output
 * body on another.
 *
 * This module is pure and shared so the SERVER can run it once at ingress:
 * ACP tool blocks, omp frames and stored transcripts all get the same answer,
 * and the client only consumes `ToolRender` (see `shared/types/chat.ts`).
 *
 * Rules, in order (each one is a measured adapter shape):
 *  1. `proc://` in the target or input path — the URL names the operation.
 *  2. a read of a tool-documentation URL (`help://`, older `xd://`).
 *  3. a bash call that IS one tool command (`resolve "…"`, `lsp --help`), or
 *     an MCP tool run THROUGH bash (`mcp__codegraph_explore … | head`).
 *  4. a virtual-device call (`write xd://lsp`, an `mcp__` name).
 *  5. the tool's own name, folded through the agent-vocabulary aliases.
 *  6. the adapter's `kind` (ACP's ten values) when no name names a panel.
 *  7. a conservative substring inference — from the title only when the call
 *     declared no name at all, from the name otherwise.
 * Anything else is `custom`, which the body renders as JSON.
 *
 * An orchestration verb (`manage_subagents`, `manage_task`, `define_subagent`,
 * `send_message`, `schedule`) has its OWN panel: antigravity titles every one
 * of them `Run <name>`, and the substring rule turned those into empty
 * Bash/Task cards that hid the call's arguments. The agent's ask spells
 * (`ask_question`, `question`, `AskUserQuestion`, …) share the ask card, which
 * draws the questions and names the answer channel the harness actually has.
 */

import type { ToolCallData, ToolType } from '@kabmo-labs/kabmo-chat/contracts/chat';
import type { ToolRender, ToolRenderKey } from '@kabmo-labs/kabmo-chat/contracts/tool-render';
import { procPathOf } from '@kabmo-labs/kabmo-omp/proc/proc';
import { soleToolCommand, bashMcpCommand } from './tool-commands';
import { canonicalAgentToolName } from './tool-aliases';
import { isRecord } from '@kabmo-labs/kabmo-guards';

export interface ToolRenderInput {
  name?: string;
  title?: string;
  type?: string;
  /** ACP `kind` — `read`/`edit`/`execute`/`other`/… */
  kind?: string;
  rawKind?: string;
  input?: unknown;
  target?: string;
  command?: string;
  details?: unknown;
}

/** Legacy names Kabmo's own surfaces (MOCK path, old transcripts) spell. */
export const LEGACY_TOOL_ALIASES: Readonly<Record<string, string>> = {
  read_file: 'read',
  view_file: 'read',
  read_file_content: 'read',
  edit_file: 'edit',
  create_file: 'write',
  write_to_file: 'write',
  replace_file_content: 'edit',
  multi_edit_file: 'edit',
  terminal: 'bash',
  run_command: 'bash',
  ast_grep: 'grep',
  new_context: 'context_notes',
  rewind: 'checkpoint',
  retain: 'memory_edit',
  recall: 'memory_edit',
  reflect: 'memory_edit',
  learn: 'memory_edit',
  yield: 'goal',
};

/** Name -> panel family. The census is the client's panel registry. */
const PANEL_KINDS: Readonly<Record<string, ToolRenderKey>> = {
  read: 'read', edit: 'edit', write: 'write', bash: 'bash', eval: 'eval',
  grep: 'grep', glob: 'grep', search_fs: 'search_fs',
  todo: 'todo', task: 'task', web_search: 'web_search',
  // Delegation spellings: a child agent is a `task` card, not a file read.
  // These are the same names `tool-identity.ts` recognises as delegations.
  spawn_subagent: 'task', invoke_subagent: 'task', spawn_agent: 'task',
  delegate: 'task', subagent: 'task', agent: 'task',
  lsp: 'lsp', ast_edit: 'ast_edit', resolve: 'resolve', reject: 'reject',
  hub: 'proc', github: 'github', checkpoint: 'checkpoint',
  security_scan: 'security_scan', debug: 'debug', manage_skill: 'manage_skill',
  context_notes: 'context_notes', memory_edit: 'memory_edit', goal: 'goal',
  ask: 'ask', think: 'think', wait: 'wait',
  // Every measured adapter spelling of the agent's own ask. They share ONE
  // card: the raw name is kept so the card can tell that the harness has no
  // dialog frame and say where the answer goes, instead of waiting forever.
  ask_question: 'ask', question: 'ask', askuserquestion: 'ask',
  ask_user: 'ask', ask_user_question: 'ask', request_user_input: 'ask',
  // The agent's own control plane. These are not file or exec operations and
  // their adapter (antigravity) sends no result, so they get one structured
  // card of its arguments instead of a guessed Bash/Task panel or raw JSON.
  manage_task: 'agent_admin', manage_subagents: 'agent_admin',
  define_subagent: 'agent_admin', send_message: 'agent_admin',
  schedule: 'agent_admin',
  // The MEASURED control-plane names of the agents themselves, in their own
  // casing folded to lowercase. None of these is a file or exec operation, and
  // the substring rules used to draw them as one (`create_goal` → write,
  // `job_list` → read, `ListAgents` → read).
  // claude-code (Claude Code 2.1 JSONL):
  monitor: 'bash', // runs a command and watches it
  croncreate: 'agent_admin', cronlist: 'agent_admin', crondelete: 'agent_admin',
  pushnotification: 'agent_admin',
  listagents: 'agent_admin', subagenthandback: 'task',
  todoread: 'todo', taskstop: 'task', taskoutput: 'task',
  // dsh's own control plane:
  create_goal: 'goal', get_goal: 'goal',
  job_list: 'proc', job_kill: 'proc', job_output: 'proc',
  list_agents: 'agent_admin', interrupt_agent: 'agent_admin',
  subagent_fork: 'task',
  // antigravity's MCP transport name. The server/tool identity is in the call's
  // input (`{ServerName, ToolName, Arguments}`), and `mcpCallIdentity` below
  // makes that structural, so a future adapter spelling the same shape also
  // lands on the MCP panel.
  call_mcp_tool: 'mcp',
  // opencode's experimental image tool writes ONE file at `path`; the Write
  // card states that path and the job result instead of raw JSON.
  experimental_image_generate: 'write',
};

/** Devices whose panel is not named after the device itself. */
const DEVICE_KINDS: Readonly<Record<string, ToolRenderKey>> = {
  ast_grep: 'grep',
  resolve: 'resolve',
  reject: 'reject',
  lsp: 'lsp',
  ast_edit: 'ast_edit',
  debug: 'debug',
};

/** ACP's ten-kind vocabulary -> the renderer family it names, when it names
 *  one. `switch_mode` stays unclassified: a plan-mode toggle is not a todo
 *  list, and drawing one was the old bug. */
const KIND_KEYS: Readonly<Record<string, ToolRenderKey>> = {
  read: 'read',
  edit: 'edit',
  delete: 'edit',
  move: 'edit',
  search: 'grep',
  execute: 'bash',
  think: 'think',
  fetch: 'web_search',
};

/** MCP servers whose adapter strips the `mcp__` prefix. opencode exposes a
 *  server's tools as `<server>_<tool>` — measured on 2.2.5: the `envsitter`
 *  server reports `envsitter_validate`, `envsitter_keys`, `envsitter_set`, … —
 *  so the server prefix is the only signal the call is an MCP call. Without
 *  this the whole battery fell to the unclassified-JSON fallback. */
const BARE_MCP_PREFIXES: readonly string[] = ['envsitter_'];

export const TOOL_RENDER_KEYS: readonly ToolRenderKey[] = [
  'read', 'edit', 'write', 'bash', 'eval', 'grep', 'search_fs', 'todo', 'task',
  'web_search', 'lsp', 'ast_edit', 'resolve', 'reject', 'proc', 'github',
  'checkpoint', 'security_scan', 'debug', 'manage_skill', 'context_notes',
  'memory_edit', 'goal', 'ask', 'think', 'mcp', 'wait', 'agent_admin', 'custom',
];

const RENDER_KEY_SET: Readonly<Record<string, true>> = Object.fromEntries(
  TOOL_RENDER_KEYS.map((key) => [key, true]),
);

/** Whether a wire value names a renderer family this build knows. */
export function isToolRenderKey(value: unknown): value is ToolRenderKey {
  return typeof value === 'string' && RENDER_KEY_SET[value] === true;
}

/** The `xd://<device>` an omp virtual-device call targets, if any. */
export function xdDevice(tool: { name?: string; type?: string; target?: string; input?: unknown }): string | undefined {
  const input = isRecord(tool.input) ? tool.input : undefined;
  const path = typeof input?.path === 'string' ? input.path : tool.target ?? '';
  if (!path.startsWith('xd://')) return undefined;
  return path.slice('xd://'.length).split(/[/?#\s]/)[0].toLowerCase() || undefined;
}

/** The documentation URL a READ names, if any. Both spellings are read:
 *  `help://` is current, `xd://` predates omp 19.1.0 and still appears in
 *  recorded transcripts. */
export function xdDocPath(tool: ToolCallData): string | undefined {
  const raw = canonicalAgentToolName(tool.name || tool.type || '').toLowerCase();
  if ((LEGACY_TOOL_ALIASES[raw] ?? raw) !== 'read') return undefined;
  const input = isRecord(tool.input) ? tool.input : undefined;
  const path = typeof input?.path === 'string' ? input.path : tool.target ?? '';
  return path.startsWith('xd://') || path.startsWith('help://') ? path : undefined;
}

export function isXdDocRead(tool: ToolCallData): boolean {
  return xdDocPath(tool) !== undefined;
}

/** The server and tool an MCP call names STRUCTURALLY, if it does.
 *
 *  antigravity sends the transport name `call_mcp_tool` and puts the identity
 *  in `rawInput` as `{ServerName, ToolName, Arguments}` — with no `mcp__`
 *  prefix anywhere, so the name rules could not see it and 152 measured calls
 *  drew raw JSON. Reading the shape (rather than only that one name) covers
 *  the next adapter that spells the same envelope. */
export function mcpCallIdentity(input: unknown): { server: string; tool: string } | undefined {
  if (!isRecord(input)) return undefined;
  const server = typeof input.ServerName === 'string' ? input.ServerName
    : typeof input.server === 'string' ? input.server
      : typeof input.serverName === 'string' ? input.serverName
        : undefined;
  const tool = typeof input.ToolName === 'string' ? input.ToolName
    : typeof input.tool === 'string' ? input.tool
      : typeof input.toolName === 'string' ? input.toolName
        : undefined;
  return server && tool ? { server, tool } : undefined;
}

/** The arguments of a structurally identified MCP call (`Arguments`/`arguments`). */
export function mcpCallArguments(input: unknown): unknown {
  if (!isRecord(input)) return undefined;
  return input.Arguments !== undefined ? input.Arguments
    : input.arguments !== undefined ? input.arguments
      : undefined;
}

/** The call described as the client's data shape, so the shared helpers above
 *  can read it. Only classification facts are filled. */
function candidate(input: ToolRenderInput): ToolCallData {
  const type = (input.type ?? '') as ToolType;
  return {
    id: 'render',
    type,
    title: input.title ?? '',
    ...(input.name ? { name: input.name } : {}),
    ...(input.target ? { target: input.target } : {}),
    ...(input.command ? { command: input.command } : {}),
    ...(input.input !== undefined ? { input: input.input as ToolCallData['input'] } : {}),
    ...(isRecord(input.details) ? { details: input.details } : {}),
  };
}

/** omp's legacy substring rules, narrowed to "no better fact exists". */
function inferFromText(text: string): ToolRenderKey | null {
  const lower = text.toLowerCase();
  if (!lower) return null;
  if (lower.includes('bash') || lower.includes('terminal') || lower.includes('shell') || lower.includes('run')) return 'bash';
  if (lower.includes('write') || lower.includes('edit') || lower.includes('patch') || lower.includes('apply')) return 'edit';
  if (lower.includes('create')) return 'write';
  if (lower.includes('read') || lower.includes('view') || lower.includes('list')) return 'read';
  if (lower.includes('grep') || lower.includes('glob')) return 'grep';
  if (lower.includes('search') || lower.includes('find')) return 'search_fs';
  if (lower.includes('web') || lower.includes('fetch') || lower.includes('http')) return 'web_search';
  if (lower.includes('todo')) return 'todo';
  if (lower.includes('task')) return 'task';
  if (lower.includes('lsp')) return 'lsp';
  if (lower.includes('eval')) return 'eval';
  if (lower.includes('github')) return 'github';
  if (lower.includes('security')) return 'security_scan';
  return null;
}

/**
 * The one renderer family for a call.
 *
 * Precedence is load-bearing. A name the host knows always wins, because a
 * plugin may own an unknown name and must still be reachable. `kind` and the
 * substring inference are fallbacks for adapters that send a title instead of
 * a tool name — the case that used to produce `type:"bash"` with no panel.
 */
export function resolveToolRender(input: ToolRenderInput): ToolRender {
  const tool = candidate(input);
  const key = panelKeyFor(tool, input);
  return key === null
    ? { key: 'custom', normalized: false }
    : { key, normalized: true };
}

function panelKeyFor(tool: ToolCallData, input: ToolRenderInput): ToolRenderKey | null {
  if (procPathOf(tool)) return 'proc';
  if (isXdDocRead(tool)) return 'read';

  // omp 19.1.0 runs rarely-used tools as bare bash commands; when the call IS
  // that invocation, the wrapped tool names the panel.
  const sole = soleToolCommand(tool);
  if (sole) {
    if (sole.dispatch.tool.startsWith('mcp__')) return 'mcp';
    const inner = DEVICE_KINDS[sole.dispatch.tool];
    if (inner) return inner;
  }

  // omp can also route an MCP tool THROUGH bash, with no `toolCommands`
  // record: `mcp__codegraph_explore "…" --maxFiles 8 2>&1 | head -300`, often
  // behind a `cd … &&`. The shell transported the call; the MCP tool is what
  // ran, so the card must draw the MCP panel. A script that only CONTAINS an
  // invocation keeps the bash panel (`bashMcpCommand` requires it to be the
  // line's own command).
  if (bashMcpCommand(tool)) return 'mcp';

  const device = xdDevice(tool);
  if (device) {
    if (device.startsWith('mcp__')) return 'mcp';
    const byDevice = DEVICE_KINDS[device];
    if (byDevice) return byDevice;
  }

  // omp also names a device call in the RESULT (`details.xdev.tool`), which is
  // the only place a call whose arguments never carried the URL has one.
  const xdev = isRecord(tool.details) && isRecord(tool.details.xdev)
    ? tool.details.xdev.tool
    : undefined;
  if (typeof xdev === 'string' && xdev) {
    const bare = (xdev.startsWith('xd://') ? xdev.slice('xd://'.length) : xdev)
      .split(/[/?#\s]/)[0].toLowerCase();
    if (bare.startsWith('mcp__')) return 'mcp';
    const byDevice = DEVICE_KINDS[bare];
    if (byDevice) return byDevice;
  }

  // An MCP call that puts the identity in its ARGUMENTS instead of in a
  // `mcp__` name — antigravity's `call_mcp_tool` is the measured case.
  if (mcpCallIdentity(tool.input)) return 'mcp';

  const declared = input.name || input.type || '';
  const raw = canonicalAgentToolName(declared).toLowerCase();
  if (raw.startsWith('mcp__')) return 'mcp';
  if (BARE_MCP_PREFIXES.some((prefix) => raw.startsWith(prefix))) return 'mcp';
  const known = PANEL_KINDS[LEGACY_TOOL_ALIASES[raw] ?? raw];
  if (known) return known;

  // An unmeasured orchestration verb (`manage_*`) is not a file or exec
  // operation: `manage_task` contains "task" and antigravity titles the call
  // `Run manage_task`, so the substring rules below would claim a panel and
  // draw an empty Bash/Task card. The six measured names were matched above.
  if (raw.startsWith('manage_')) return null;

  const byKind = KIND_KEYS[input.kind ?? input.rawKind ?? ''];
  if (byKind) return byKind;

  // Prose inference is a fallback for a call that declared NO name — the
  // adapter put its identity in a title (which the ACP mapper lifts into
  // `name`). A title is display copy: an unknown NAME is a real identity (a
  // plugin/MCP tool), and guessing from a substring of either opened the
  // wrong panel.
  if (!declared) return inferFromText(input.title ?? '') ?? null;
  return inferFromText(raw) ?? null;
}
