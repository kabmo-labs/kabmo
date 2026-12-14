/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What a tool card's header says: its title and the one line under it.
 *
 * This was a chain of `else if` inside the card, which made the header
 * inseparable from the markup and pushed the file past the repo's size ceiling.
 * It is a pure function of the tool call now, so the naming rules can be read
 * (and tested) without mounting anything.
 *
 * The title comes from the tool's own name; the subtitle is the most specific
 * identifier available — a device's action, an eval's own label, an MCP tool's
 * subject, the target path. A subtitle is never a raw `xd://` URL: the device
 * names the action, and the URL is transport.
 */

import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';
import { toTitleCase } from '@/shared/lib/chat/title-case';
import { capitalizeFirstLetter } from '@/shared/lib/chat/capitalize';
import { isRecord } from '@kabmo-labs/kabmo-guards';
import { parseAskQuestions } from '@/shared/lib/chat/ask-questions';
import { procOpLabel, procPathOf, procViewOf } from '@kabmo-labs/kabmo-omp/proc/proc';
import { waitViewOf } from '@/shared/lib/omp/session/wait';
import { jobSubject } from '@/shared/lib/omp/session/job-progress';
import { isXdDocRead, xdDocPath } from '@/client/components/workspace/chat-timeline/tool-renderers/registry';
import { resolveTargetFile } from '@/client/components/workspace/chat-timeline/tool-renderers';
import {
  evalInputTitle,
  mcpSubjectOf,
  mcpToolNameOf,
  xdevOf,
} from '@/client/components/workspace/chat-timeline/tool-renderers/shared/card-helpers';

export interface ToolCardHeader {
  title: string;
  /**
   * The row's subject, in FULL. The row clips it with CSS (`truncate`) at its
   * own right edge, so the ellipsis lands beside the outcome/facts; a
   * character cap here put a literal `…` mid-row whenever the command was
   * longer than the cap, far from the data. The accessible label is bounded
   * separately in `toolToggleLabel`.
   */
  subtitle?: string;
}

function subtitleFromTitle(title: string): { title: string; subtitle?: string } | null {
  const parts = title.split(/\s+[—\-:]\s+/);
  if (parts.length < 2) return null;
  return { title: toTitleCase(parts[0].trim()), subtitle: parts.slice(1).join(' — ').trim() };
}

function deriveToolCardHeader(tool: ToolCallData, toolKey: string): ToolCardHeader {
  // ── proc:// calls: the URL names the process and the operation ────────────
  // The transport is `read`/`write`, so without this the card said "Write" for
  // a service stop and "Read" for a job status. The op comes from the result
  // when omp reports one (`stop`, `stdin`, `mode`, `cancel`) and from the path
  // otherwise.
  if (toolKey === 'proc' || procPathOf(tool)) {
    const view = procViewOf(tool);
    const id = view?.daemon?.name ?? view?.job?.id ?? view?.id ?? '';
    const op = procOpLabel(view?.op ?? '');
    return {
      title: 'Proc',
      subtitle: [op, id].filter(Boolean).join(' · ') || undefined,
    };
  }

  // ── read xd://<device>: the URL IS the identity ───────────────────────────
  // A device CALL's target is transport and is hidden (`toolCardSubtitle`), but
  // this is the documentation OF that device — `xd://lsp` is what was read, and
  // the card would otherwise be a bare "Read" with nothing naming it.
  if (isXdDocRead(tool)) {
    return { title: 'Read', subtitle: xdDocPath(tool) };
  }

  // ── device calls: the device's own action names it ────────────────────────
  if (toolKey === 'lsp' || toolKey === 'ast_edit') {
    const xdev = xdevOf(tool);
    const action = xdev?.args?.action;
    const file = xdev?.args?.file ?? xdev?.args?.paths?.[0];
    return {
      title: toolKey === 'lsp' ? 'LSP' : 'AST Edit',
      subtitle: [action, file].filter(Boolean).join(' · ') || undefined,
    };
  }
  if (toolKey === 'resolve' || toolKey === 'reject') {
    return { title: toolKey === 'resolve' ? 'Resolve Proposal' : 'Reject Proposal' };
  }

  // ── shell: the command is the identity, never a title to capitalize ───────
  // opencode reports the command as the tool title (`pwd && ls -la`), and the
  // generic rule title-cased it into `Pwd && Ls La`. The body already draws
  // the command; the header names the family and repeats the first line so a
  // collapsed card still says what ran.
  if (toolKey === 'bash') {
    const input = isRecord(tool.input) ? tool.input : undefined;
    const command = typeof input?.command === 'string'
      ? input.command.split('\n')[0]
      : undefined;
    if (command) return { title: 'Bash', subtitle: command };
  }

  // ── todo / ask ────────────────────────────────────────────────────────────
  // A todo's progress is a FACT, not a title line: `toolSummary` derives it from
  // `details.phases` — the same source the Todo panel reads — so it renders as a
  // chip. Naming it in the subtitle too would be the second reader of one
  // quantity, and the two disagreed: this used to parse the result's TEXT, which
  // a `todo` call does not always carry.
  if (toolKey === 'todo' || tool.name === 'todo' || tool.type === 'todo') {
    return { title: 'Todo' };
  }
  if (toolKey === 'ask') {
    const asked = parseAskQuestions(tool).length;
    return { title: 'Question', subtitle: asked > 0 ? `Asked ${asked} question${asked === 1 ? '' : 's'}` : undefined };
  }

  // ── eval: `input.title` is omp's own label for the cell ──────────────────
  const evalTitle = toolKey === 'eval' ? evalInputTitle(tool) : undefined;
  if (evalTitle) return { title: evalTitle, subtitle: undefined };

  // ── MCP: the tool names the action, never the transport ──────────────────
  const mcpName = mcpToolNameOf(tool);
  if (mcpName) {
    const subject = mcpSubjectOf(tool);
    return { title: toTitleCase(mcpName), subtitle: subject };
  }

  // ── wait: the card says WHAT it blocks on, not just "Wait" ────────────────
  // The generic path printed the tool name and nothing else, so a card that
  // blocked for two minutes was indistinguishable from a call that never ran.
  // The subtitle names the job (or the message) the wait was for; the clock is
  // a fact chip, not a title line. The subject comes from `jobSubject`, the same
  // resolver the job rows read, so a header and its row cannot name different
  // things — and since omp 18.15.0 that means the model's intent when it gave
  // one, with the raw command as the fallback.
  if (toolKey === 'wait') {
    const view = waitViewOf(tool);
    const job = view?.jobs[0];
    const subject =
      (job ? jobSubject(job).primary?.split('\n')[0]?.trim() : undefined) || job?.id || view?.waited[0]?.from;
    return { title: 'Wait', subtitle: subject };
  }

  // ── generic: a "name — subject" title splits, otherwise the name stands ──
  const fromTitle = tool.title ? subtitleFromTitle(tool.title) : null;
  if (fromTitle) return { title: fromTitle.title, subtitle: fromTitle.subtitle };

  // The `task` tool carries its subagent in `tasks[0]`, not in its title.
  if (toolKey === 'task' && tool.input && typeof tool.input === 'object') {
    const tasks = (tool.input as Record<string, unknown>).tasks;
    const first = Array.isArray(tasks) ? tasks[0] : undefined;
    if (first && typeof first === 'object') {
      const name = (first as Record<string, unknown>).name;
      const agent = (first as Record<string, unknown>).agent;
      if (typeof name === 'string' && name) {
        return { title: toTitleCase(tool.title || 'Task'), subtitle: `${name}${typeof agent === 'string' && agent ? ` · ${agent}` : ''}` };
      }
    }
  }

  if (tool.title) return { title: toTitleCase(tool.title) };
  return { title: toTitleCase(toolKey || tool.name || 'Tool Call') };
}

/**
 * The header a card draws. Its title is PROSE, so it always opens with a
 * capital: most branches title-case their input, but the branch that forwards a
 * producer's own label (an `eval`'s `input.title`) would print the model's
 * lower-case sentence as the card's name. Enforced here, once, so a new branch
 * cannot reintroduce a lower-cased header.
 */
export function toolCardHeader(tool: ToolCallData, toolKey: string): ToolCardHeader {
  const header = deriveToolCardHeader(tool, toolKey);
  const title = capitalizeFirstLetter(header.title);
  return title === header.title ? header : { ...header, title };
}

/**
 * The subtitle to render: the header's own, else the target file, else the raw
 * detail. A value that is only an `xd://` URL is never shown — the device
 * already named the action in the title, and the URL is transport. The target
 * file is filtered the same way, because `resolveTargetFile` reads `tool.target`
 * and a device call's target IS the URL.
 */
export function toolCardSubtitle(tool: ToolCallData, header: ToolCardHeader): string | undefined {
  const isDocUrl = (value: string) => value.startsWith('xd://') || value.startsWith('help://');
  if (header.subtitle && (!isDocUrl(header.subtitle) || isXdDocRead(tool))) return header.subtitle;
  const target = resolveTargetFile(tool);
  if (target && !isDocUrl(target)) return target;
  if (header.subtitle) return undefined;
  if (tool.detail && !isDocUrl(tool.detail)) return tool.detail;
  return undefined;
}
