/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A tool call that ran as a bash TOOL COMMAND (omp 19.1.0).
 *
 * omp replaced its `xd://` devices with tool commands: rarely-used tools are
 * unmounted from the request and installed as bare commands of the embedded
 * shell, so the model runs `resolve "reason"` or `lsp --help` through `bash`
 * instead of writing to a virtual URL. Each invocation is recorded on the
 * result's `details.toolCommands[]` — `{tool, mode, exitCode, args?, inner?}` —
 * and the wrapped tool's own `details` ride `inner`.
 *
 * Two things a card needs from that:
 *
 *  - `sole`: the bash call IS that tool's call, with no other command on the
 *    line. Then the card must draw the tool's own panel (`Resolve`, `Lsp`)
 *    instead of a terminal console, exactly as omp's own transcript does.
 *  - `dispatch`: the record itself, for a call that ran alongside other
 *    commands (a real shell script that happened to invoke one).
 *
 * The `sole` rule mirrors omp's `isSoleInvocation`: the line starts with the
 * tool word, and nothing that would change what ran (a pipe, a redirect, a
 * substitution, a background job, a compound separator) appears outside quotes.
 */

import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';

/** One record of `details.toolCommands`. */
export interface ToolCommandDispatch {
  tool: string;
  mode: 'help' | 'execute';
  exitCode: number;
  args?: Record<string, unknown>;
  inner?: unknown;
}

/** Characters that make a shell line more than one bare command. */
const COMPOUND: Record<string, true> = {
  ';': true, '&': true, '|': true, '<': true, '>': true,
  '(': true, ')': true, '\n': true, '\r': true,
};

/** True when `command` is exactly one invocation of `tool`. */
export function isSoleInvocation(command: string | undefined, tool: string): boolean {
  const line = command?.trim();
  if (!line) return false;
  if (line !== tool && !line.startsWith(`${tool} `) && !line.startsWith(`${tool}\t`)) return false;
  let quote: '"' | "'" | undefined;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index] as string;
    if (quote === "'") {
      if (char === "'") quote = undefined;
      continue;
    }
    if (char === '\\') {
      index += 1;
      continue;
    }
    if (quote === '"') {
      if (char === '"') quote = undefined;
      // A substitution inside double quotes still runs something else.
      else if (char === '$' || char === '`') return false;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (COMPOUND[char] === true) return false;
  }
  return true;
}

function isDispatch(value: unknown): value is ToolCommandDispatch {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.tool === 'string' &&
    (record.mode === 'help' || record.mode === 'execute') &&
    typeof record.exitCode === 'number'
  );
}

/** Every tool-command dispatch recorded on a result, in invocation order. */
export function toolCommandDispatches(tool: ToolCallData): ToolCommandDispatch[] {
  const raw = (tool.details as Record<string, unknown> | undefined)?.toolCommands;
  if (!Array.isArray(raw)) return [];
  return raw.filter(isDispatch);
}

/** The tool call's own command, from its arguments. */
function commandOf(tool: ToolCallData): string | undefined {
  const input = tool.input;
  if (typeof input === 'string') return input;
  if (input && typeof input === 'object' && typeof (input as Record<string, unknown>).command === 'string') {
    return (input as Record<string, unknown>).command as string;
  }
  return typeof tool.command === 'string' ? tool.command : undefined;
}

/**
 * The tool command this call IS, or undefined.
 *
 * `sole` is the case a card must render as the wrapped tool: one execute
 * dispatch whose command line is that invocation and nothing else. A `--help`
 * dispatch is not one — it printed usage, not a result.
 */
export function soleToolCommand(
  tool: ToolCallData,
): { dispatch: ToolCommandDispatch; args: Record<string, unknown> } | undefined {
  const dispatches = toolCommandDispatches(tool);
  if (dispatches.length !== 1) return undefined;
  const dispatch = dispatches[0];
  if (dispatch.mode !== 'execute') return undefined;
  const command = commandOf(tool);
  // omp 19.8.2 namespaces an MCP server above `mcp.namespaceThreshold` behind
  // one `mcp-<base>` bash command; the dispatch still names the member tool
  // (`mcp__<server>_<tool>`), so the sole line starts with the namespace word,
  // not the tool name.
  const namespaceWord = dispatch.tool.startsWith('mcp__')
    ? MCP_NAMESPACE_WORD.exec(command?.trim() ?? '')?.[1]
    : undefined;
  if (namespaceWord !== undefined) {
    if (!isSoleInvocation(command, namespaceWord)) return undefined;
  } else if (!isSoleInvocation(command, dispatch.tool)) {
    return undefined;
  }
  return { dispatch, args: dispatch.args ?? {} };
}

/** omp is not the only producer of a bash MCP call: the model itself runs
 *  `mcp__<tool> …` through `bash` when it chooses the shell (measured on
 *  omp 19.4.8 sessions), and no `toolCommands` record exists for that line.
 *  The call is still the MCP tool — the shell only transported it — so the
 *  card must draw the MCP panel instead of a terminal. */
export interface BashMcpCommand {
  /** The full command word, `mcp__codegraph_explore`. */
  tool: string;
  /** The same name without the transport prefix, `codegraph_explore`. */
  name: string;
  /** Flags and positionals of the invocation, parsed for the panel. */
  args: Record<string, unknown>;
}

/** A leading `cd <dir> &&`/`;` wrapper, which navigates before the call. */
const LEADING_CD = /^cd\s+(?:'[^']*'|"[^"]*"|[^\s;&|]+)\s*(?:&&|;)\s*/;
/** A leading `NAME=value` assignment, which configures the call. */
const LEADING_ENV = /^[A-Za-z_][A-Za-z0-9_]*=(?:'[^']*'|"[^"]*"|[^\s;&|]*)\s+/;
/** The MCP command word: `mcp__` and a tool name, never a path. */
const MCP_TOOL_WORD = /^(mcp__[A-Za-z0-9_.-]+)(?=$|[\s|<>])/;
/** The namespaced MCP server command omp 19.8.2 uses (`mcp-<base>`). */
const MCP_NAMESPACE_WORD = /^(mcp-[A-Za-z0-9_.-]+)(?=$|[\s|<>])/;

/** True when the line runs another command after the MCP invocation
 *  (`;`, a newline, `&&`, `||`). A pipe or a redirect only post-processes the
 *  one call's output and is allowed. Quoted separators are literal text. */
function hasCommandSeparator(text: string): boolean {
  let quote: '"' | "'" | undefined;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] as string;
    if (quote === "'") {
      if (char === "'") quote = undefined;
      continue;
    }
    if (char === '\\') {
      index += 1;
      continue;
    }
    if (quote === '"') {
      if (char === '"') quote = undefined;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === ';' || char === '\n' || char === '\r') return true;
    else if ((char === '&' || char === '|') && text[index + 1] === char) return true;
  }
  return false;
}

/** The argument segment of the invocation: everything before the first
 *  unquoted pipe or redirect, so `2>&1` and `| head` are not arguments. */
function argumentSegment(text: string): string {
  let quote: '"' | "'" | undefined;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] as string;
    if (quote === "'") {
      if (char === "'") quote = undefined;
      continue;
    }
    if (char === '\\') {
      index += 1;
      continue;
    }
    if (quote === '"') {
      if (char === '"') quote = undefined;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '|' || char === '<' || char === '>') {
      let start = index;
      while (start > 0 && !/\s/.test(text[start - 1] as string)) start -= 1;
      return text.slice(0, start).trim();
    }
  }
  return text.trim();
}

/** Shell words of an argument segment, with quotes and escapes resolved. */
function shellTokens(text: string): string[] {
  const tokens: string[] = [];
  let token = '';
  let started = false;
  let quote: '"' | "'" | undefined;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] as string;
    if (quote === "'") {
      if (char === "'") quote = undefined;
      else token += char;
      continue;
    }
    if (char === '\\') {
      const next = text[index + 1];
      if (next !== undefined) {
        token += next;
        started = true;
        index += 1;
      }
      continue;
    }
    if (quote === '"') {
      if (char === '"') quote = undefined;
      else token += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      started = true;
      continue;
    }
    if (/\s/.test(char)) {
      if (started) {
        tokens.push(token);
        token = '';
        started = false;
      }
      continue;
    }
    token += char;
    started = true;
  }
  if (started) tokens.push(token);
  return tokens;
}

/** Flags as their own keys, positionals under `args`, so the MCP panel draws
 *  the invocation the same way it draws a parsed `toolCommands[].args`. */
function parseMcpArgs(tokens: string[]): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  const positional: string[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] as string;
    if (!token.startsWith('-') || token === '-') {
      positional.push(token);
      continue;
    }
    const equals = token.indexOf('=');
    if (equals > 1) {
      args[token.slice(0, equals).replace(/^-+/, '')] = token.slice(equals + 1);
      continue;
    }
    const key = token.replace(/^-+/, '');
    const next = tokens[index + 1];
    if (next !== undefined && !next.startsWith('-')) {
      args[key] = next;
      index += 1;
    } else {
      args[key] = true;
    }
  }
  if (positional.length === 1) args.args = positional[0];
  else if (positional.length > 1) args.args = positional;
  return args;
}

/**
 * The MCP tool a bash line invokes as its own command, or undefined.
 *
 * Measured shapes: `mcp__codegraph_explore "…" --maxFiles 8 2>&1 | head -300`,
 * `cd /repo && mcp__codegraph_explore --help`, and a bare `mcp__bofis_whoami`.
 * A shell script that merely CONTAINS an invocation (`run() { … mcp__…; }`,
 * `if …; then mcp__…; fi`, `sleep 25; …; mcp__…`) keeps the bash panel.
 */
export function bashMcpCommand(tool: ToolCallData): BashMcpCommand | undefined {
  const line = commandOf(tool)?.trim();
  if (!line) return undefined;

  let rest = line;
  for (;;) {
    const cd = LEADING_CD.exec(rest);
    if (cd) {
      rest = rest.slice(cd[0].length);
      continue;
    }
    const env = LEADING_ENV.exec(rest);
    if (env) {
      rest = rest.slice(env[0].length);
      continue;
    }
    break;
  }

  const word = MCP_TOOL_WORD.exec(rest);
  if (!word) {
    const namespaced = MCP_NAMESPACE_WORD.exec(rest);
    if (!namespaced) return undefined;
    const afterNamespace = rest.slice(namespaced[0].length);
    if (hasCommandSeparator(afterNamespace)) return undefined;
    const dispatch = toolCommandDispatches(tool).find((entry) => entry.tool.startsWith('mcp__'));
    if (!dispatch) return undefined;
    return {
      tool: dispatch.tool,
      name: dispatch.tool.slice('mcp__'.length),
      args: dispatch.args ?? parseMcpArgs(shellTokens(argumentSegment(afterNamespace))),
    };
  }
  const after = rest.slice(word[0].length);
  if (hasCommandSeparator(after)) return undefined;
  const toolWord = word[1] as string;
  return {
    tool: toolWord,
    name: toolWord.slice('mcp__'.length),
    args: parseMcpArgs(shellTokens(argumentSegment(after))),
  };
}

/** The wrapped tool's own result details of a sole dispatch (`dispatch.inner`). */
export function soleInnerDetails(tool: ToolCallData): Record<string, unknown> | undefined {
  const sole = soleToolCommand(tool);
  const inner = sole?.dispatch.inner;
  return inner && typeof inner === 'object' ? (inner as Record<string, unknown>) : undefined;
}
