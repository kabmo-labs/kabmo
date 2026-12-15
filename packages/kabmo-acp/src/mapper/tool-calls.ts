/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The tool-call half of the ACP mapper: create on first sight, PATCH afterwards.
 *
 * Split out of `frames.ts` because the v1 and v2 lifecycles now share one
 * accumulator and the file ceiling is real. The rules are the same in both
 * versions:
 *
 *  - a `tool_call_update` for an unknown id CREATES the call (v2 has no separate
 *    create notification; v1's `tool_call` is just the first update);
 *  - every field but `toolCallId` is a patch: omitted = unchanged, `null` =
 *    cleared, a value = replaced;
 *  - a completed/failed/cancelled update often carries no content, so the card's
 *    body must come from the accumulated state.
 *
 * The card itself is a block of the accumulated assistant message, so the host
 * owns that array and the snapshot; this class never touches either directly.
 */

import type { AgentEvent } from '@kabmo-labs/kabmo-omp/contracts/events';
import { isRecord } from '@kabmo-labs/kabmo-guards';
import { acpContentDetails,
acpContentText,
acpToolDetails,
acpToolOutput,
acpToolTarget, } from './mapper';
import { delegationLabel, resolveToolIdentity } from './tool-identity';
import { blockOf,
KIND_TOOL_NAME,
terminalDataText,
terminalMeta,
toolArgs,
toolContentArgs,
type ToolCallBlock, } from './tool-shape';
import type { AcpToolStatus } from '@kabmo-labs/kabmo-acp/protocol/protocol';
import { endFrame, isFinal, opensCall, type OpenTool } from './tool-model';

export interface ToolCallHost {
  pushBlock(block: ToolCallBlock): void;
  /** Replace an already-drawn card (a patch that filled in its arguments).
   *  True when the OPEN row holds it, so the caller can emit a refresh. */
  updateBlock(block: ToolCallBlock): boolean;
  snapshot(): Record<string, unknown>;
  /** Frames that close the row the host already painted, before this card is
   *  added to a new one. A card written after prose belongs to the next row:
   *  the timeline draws a row's text above its cards. */
  beginToolBlock(): AgentEvent[];
}

export class AcpToolCalls {
  private readonly calls = new Map<string, OpenTool>();
  /** v2 terminal id → the tool call that owns it. The agent names a command's
   *  terminal after its call, but the mapping is learned from the call's
   *  `{type:"terminal"}` content block so a different id still resolves. */
  private readonly terminals = new Map<string, string>();

  constructor(private readonly host: ToolCallHost) {}

  /** Forget per-turn state (an aborted run, a fresh load). */
  reset(): void {
    this.calls.clear();
    this.terminals.clear();
  }

  /** Tool calls still running — the driver closes them if the agent exits. */
  openCalls(): string[] {
    return [...this.calls.values()]
      .filter((call) => call.status === 'pending' || call.status === 'in_progress' || call.status === 'paused')
      .map((call) => call.id);
  }

  /** The published card's kind and title, for a permission patch that names only its id. */
  identityOf(toolCallId: string): { kind?: OpenTool['kind']; title?: string } | undefined {
    const call = this.calls.get(toolCallId);
    if (!call || (call.kind === undefined && call.title === undefined)) return undefined;
    return {
      ...(call.kind ? { kind: call.kind } : {}),
      ...(call.title ? { title: call.title } : {}),
    };
  }

  /** First sight of an id: draw the card and register it while it runs. */
  open(update: Record<string, unknown>): AgentEvent[] {
    const toolCallId = typeof update.toolCallId === 'string' ? update.toolCallId : '';
    if (!toolCallId) return [];
    // The identity is resolved, not read off the top level: grok names its tool
    // in `_meta` and cursor names it in `rawInput._toolName`, and reading only
    // `update.name` made a subagent a generic tool (or, with `kind` alone, a
    // file read).
    const identity = resolveToolIdentity(update);
    const rawInput = update.rawInput;
    let args = toolArgs(rawInput) ?? toolContentArgs(update.content, identity.name);
    const title = typeof update.title === 'string' ? update.title : undefined;
    // omp's ACP adapter titles a shell or eval call with its command/cell text
    // and puts the brief intent in `_meta.intent` (`acp-event-mapper.ts`), so a
    // client that reads only `title` shows the command where the TUI shows what
    // the call is for. Older adapters omit the field; a blank one is no intent.
    const metaRecord = isRecord(update._meta) ? update._meta : isRecord(update.meta) ? update.meta : undefined;
    const metaIntent = typeof metaRecord?.intent === 'string' ? metaRecord.intent.trim() : '';
    const kind = identity.kind;
    // pi-acp sends NO arguments for a shell call: its `tool_call.title` IS the
    // command, and its result arrives through the terminal `_meta`. Without
    // this the Bash card had no command line at all. Only a shell call with no
    // command of its own takes the title, so an adapter that sends both keeps
    // the argument it sent.
    // An MCP call is not a shell command: its rawInput is `{server, tool,
    // arguments}`, and copying the title in as `command` made the MCP card
    // claim a command line it never ran.
    if (kind === 'execute' && title && identity.name?.startsWith('mcp__') !== true && typeof args?.command !== 'string' && typeof args?.cmd !== 'string') {
      args = { ...(args ?? {}), command: title };
    }
    // An adapter that sends NO tool name (codex-acp's file change is `title:
    // "Editing files"` and nothing else) leaves the card with no identity, so
    // the renderer falls back to a generic body. The kind IS the identity
    // there, and naming the call by it is what puts the Edit/Bash/Read panel on
    // the card. A name the adapter DID send is never overridden — the aliases
    // cover those vocabularies, and a plugin may own an unknown name.
    const name = identity.name ?? (kind ? KIND_TOOL_NAME[kind] : undefined) ?? title ?? 'tool';
    // A delegation IS a subagent: it gets the `task` panel, not the read/edit
    // one, and its label is the child's task so the card says what it is doing.
    const delegation = delegationLabel(name, args, title);
    // The child's task for a delegation, omp's own intent label next, and the
    // adapter's title as the last resort.
    const intent = delegation ?? (metaIntent || undefined) ?? title;
    const status = typeof update.status === 'string' ? (update.status as AcpToolStatus) : 'pending';
    this.learnTerminals(toolCallId, update.content);
    // Close the prose row FIRST: once this block is in the accumulator, the
    // close would carry the card into the text row and the timeline would draw
    // it above prose the agent sent before it.
    const frames: AgentEvent[] = this.host.beginToolBlock();
    // The block carries only the FACTS an adapter reported (name, kind,
    // rawKind, args). The renderer family is resolved once on the server from
    // these, so a delegation is named by its canonical name (`task`) rather
    // than by a translation this file invents.
    this.host.pushBlock(blockOf({
      id: toolCallId,
      name,
      title,
      kind,
      args,
      rawKind: identity.rawKind,
    }));

    frames.push(
      {
        type: 'message_update',
        message: this.host.snapshot(),
        assistantMessageEvent: { type: 'toolcall_start' },
      },
      {
        type: 'tool_execution_start',
        toolCallId,
        toolName: name,
        ...(args ? { args } : {}),
        // The child's task for a delegation, omp's own intent label next, and
        // the adapter's title as the last resort.
        ...(intent ? { intent } : {}),
        ...(acpToolTarget(update.locations, rawInput) ? { target: acpToolTarget(update.locations, rawInput) } : {}),
      },
    );

    const meta = terminalMeta(update._meta);
    // The call is registered even when this frame already closes it: an
    // adapter may send the result in a SECOND update (`pi-acp` opens a shell
    // call as completed and reports the output in the next frame), and an
    // unregistered id made that update create a duplicate card named after the
    // missing title instead of completing the one on screen.
    this.calls.set(toolCallId, {
      id: toolCallId,
      name,
      kind,
      title,
      status,
      args,
      ...(identity.rawKind ? { rawKind: identity.rawKind } : {}),
      ...(meta.output ? { metaOutput: meta.output } : {}),
      ...(meta.exitCode !== undefined ? { metaExit: meta.exitCode } : {}),
      rawOutput: update.rawOutput,
      content: update.content,
      locations: update.locations,
      startedAt: Date.now(),
    });
    if (isFinal(status)) {
      frames.push(endFrame(update, toolCallId, name, status, meta));
    }
    return frames;
  }

  /** Patch an existing call; an unknown id is a create (v2's only shape). */
  patch(update: Record<string, unknown>): AgentEvent[] {
    const toolCallId = typeof update.toolCallId === 'string' ? update.toolCallId : '';
    if (!toolCallId) return [];
    const existing = this.calls.get(toolCallId);
    if (!existing) {
      // A bare FINAL patch for an id this client never saw closes a card it
      // never drew (omp 19.7.0's `omp-side:` approvals), not a new call; a
      // non-final status still opens, which is v2's create shape.
      if (!opensCall(update) && typeof update.status === 'string' && isFinal(update.status as AcpToolStatus)) return [];
      return this.open(update);
    }

    // ACP's patch rule applies to `rawInput` too, and opencode RELIES on it:
    // `session.tool.input.started` opens the call with `{}` and the real
    // arguments arrive on the next `tool_call_update`. Ignoring the bag left
    // the Bash card without its command and the Read card without its path.
    // The row is refreshed so the card on screen gets them before the result.
    const frames: AgentEvent[] = [];
    if (update.rawInput !== undefined) {
      existing.args = toolArgs(update.rawInput);
      if (this.host.updateBlock(blockOf(existing))) {
        frames.push({
          type: 'message_update',
          message: this.host.snapshot(),
          assistantMessageEvent: { type: 'toolcall_start' },
        });
      }
    }

    if (update.rawOutput !== undefined) existing.rawOutput = update.rawOutput;
    if (update.content !== undefined) {
      existing.content = update.content;
      this.learnTerminals(toolCallId, update.content);
    }
    if (update.locations !== undefined) existing.locations = update.locations;
    if (typeof update.title === 'string') existing.title = update.title;
    const meta = terminalMeta(update._meta);
    // A terminal channel reports output in DELTAS; pi reports its whole result
    // in one frame. Appending is right for the former and a no-op duplicate for
    // the latter (it sends `terminal_output` once).
    if (meta.output) existing.metaOutput = `${existing.metaOutput ?? ''}${meta.output}`;
    if (meta.exitCode !== undefined) existing.metaExit = meta.exitCode;
    const status = typeof update.status === 'string' ? (update.status as AcpToolStatus) : existing.status;
    existing.status = status;

    const result = existing.rawOutput ?? (existing.content === undefined ? undefined : { content: existing.content });
    const baseDetails = acpToolDetails(existing.rawOutput) ?? acpContentDetails(existing.content);
    const details = baseDetails || existing.metaExit !== undefined
      ? { ...baseDetails, ...(existing.metaExit !== undefined ? { exitCode: existing.metaExit } : {}) }
      : undefined;

    if (isFinal(status)) {
      this.calls.delete(toolCallId);
      this.forgetTerminals(toolCallId);
      return [...frames, {
        type: 'tool_execution_end',
        toolCallId,
        toolName: existing.name,
        result,
        isError: status !== 'completed' || (existing.metaExit !== undefined && existing.metaExit !== 0),
        details,
        durationMs: Math.max(0, Date.now() - existing.startedAt),
        output: acpToolOutput(existing.rawOutput) || acpContentText(existing.content) || existing.metaOutput || '',
      }];
    }

    return [...frames, this.updateFrame(existing)];
  }

  /**
   * v2 `terminal_update`: the agent's own terminal for one command.
   *
   * Claude reports a Bash result ONLY here — `output.data` is base64 of the
   * display bytes and `exitStatus.exitCode` is the real outcome, while its
   * final `tool_call_update` carries `status` alone. Applying this before the
   * final patch is what gives the card its body and a truthful exit code.
   */
  terminal(update: Record<string, unknown>): AgentEvent[] {
    const call = this.terminalCall(update.terminalId);
    if (!call) return [];
    let changed = false;
    const output = isRecord(update.output) ? terminalDataText(update.output.data) : undefined;
    if (output !== undefined) {
      // The adapter sends a SNAPSHOT here (and deltas via
      // `terminal_output_chunk`), so it replaces what the terminal showed.
      call.metaOutput = output;
      changed = true;
    }
    const exitStatus = isRecord(update.exitStatus) ? update.exitStatus : undefined;
    if (typeof exitStatus?.exitCode === 'number') {
      call.metaExit = exitStatus.exitCode;
      changed = true;
    }
    return changed ? [this.updateFrame(call)] : [];
  }

  /** v2 `terminal_output_chunk`: one base64 delta of a running terminal. */
  terminalChunk(update: Record<string, unknown>): AgentEvent[] {
    const call = this.terminalCall(update.terminalId);
    const delta = terminalDataText(update.data);
    if (!call || delta === undefined) return [];
    call.metaOutput = `${call.metaOutput ?? ''}${delta}`;
    return [this.updateFrame(call)];
  }

  private terminalCall(terminalId: unknown): OpenTool | undefined {
    if (typeof terminalId !== 'string' || !terminalId) return undefined;
    return this.calls.get(this.terminals.get(terminalId) ?? terminalId);
  }

  /** Learn the terminal ids a call owns from its `{type:"terminal"}` blocks. */
  private learnTerminals(toolCallId: string, content: unknown): void {
    if (!Array.isArray(content)) return;
    for (const block of content) {
      if (!isRecord(block) || block.type !== 'terminal') continue;
      const terminalId = typeof block.terminalId === 'string' ? block.terminalId : '';
      if (terminalId) this.terminals.set(terminalId, toolCallId);
    }
  }

  private forgetTerminals(toolCallId: string): void {
    for (const [terminalId, id] of this.terminals) {
      if (id === toolCallId) this.terminals.delete(terminalId);
    }
  }

  private updateFrame(call: OpenTool): AgentEvent {
    return {
      type: 'tool_execution_update',
      toolCallId: call.id,
      toolName: call.name,
      partialResult: call.rawOutput ?? (call.content === undefined ? undefined : { content: call.content }),
      // The flattened read travels with the raw result so the card is not
      // blank while the call is running.
      output: acpToolOutput(call.rawOutput) || acpContentText(call.content) || call.metaOutput || '',
    };
  }

  /** v2 `tool_call_content_chunk`: append one content item to an open call. */
  appendContent(update: Record<string, unknown>): AgentEvent[] {
    const toolCallId = typeof update.toolCallId === 'string' ? update.toolCallId : '';
    const item = update.content;
    if (!toolCallId || item === undefined || item === null) return [];
    const existing = this.calls.get(toolCallId);
    if (!existing) return this.open({ ...update, content: [item] });
    const current = Array.isArray(existing.content) ? existing.content : [];
    existing.content = [...current, item];
    return [];
  }
}
