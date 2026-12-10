/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Commands Kabmo answers itself, checked before anything can reach the model.
 *
 * Two sets, and both MUST run ahead of the TUI-only guard:
 *
 *   - `/btw [question]` is the side-question panel's entry point. omp implements
 *     `/btw` in its TUI only, so the guard would refuse the very command Kabmo
 *     answers — a bare `/btw` just opens the panel's history.
 *   - a command a PLUGIN contributed through `commandPaletteAction` is local
 *     work the popup advertised, so it must never arrive as literal text (RPC
 *     has no expansion for it, and omp would improvise a turn around the
 *     string). A plugin may legitimately claim a name omp implements only in its
 *     TUI, and refusing the row the popup just offered would be the composer
 *     contradicting itself.
 *
 * The three UI verbs (`/tree`, `/copy`, `/open`) publish a client signal and
 * let the timeline open the surface: the dispatcher runs on the send path and
 * has no messages, no modal state and no browser tab.
 */

import type { Attachment } from '@kabmo-labs/kabmo-chat/contracts/chat';
import { dispatchBtwCommand } from '@/client/hooks/chat/btw/intercept';
import { dispatchPluginCommand } from '@/client/hooks/chat/timeline/plugin-commands';
import { publishClientSignal } from '@/client/lib/signals';

/** The command token of a draft, or null when the text does not start with one. */
function slashCommandName(text: string): string | null {
  const match = /^\s*\/([a-z0-9][a-z0-9:_-]*)/i.exec(text);
  return match ? match[1].toLowerCase() : null;
}

/** True when the text was answered locally — the caller clears the composer and returns. */
export function dispatchLocalCommand(
  text: string,
  attachments: Attachment[],
  sessionId?: string | null,
): boolean {
  if (dispatchBtwCommand(text, attachments) || dispatchPluginCommand(text)) return true;
  if (!sessionId) return false;

  const name = slashCommandName(text);
  if (name === 'tree') {
    publishClientSignal('session-tree-open', { sessionId });
    return true;
  }
  if (name === 'copy') {
    publishClientSignal('copy-picker-open', { sessionId });
    return true;
  }
  if (name === 'open') {
    publishClientSignal('open-last-link', { sessionId });
    return true;
  }
  if (name === 'hub' || name === 'subagents') {
    publishClientSignal('agent-hub-open', { sessionId });
    return true;
  }
  if (name === 'annotate') {
    publishClientSignal('annotate-open', { sessionId });
    return true;
  }
  return false;
}