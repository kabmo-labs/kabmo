/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's props, split from its implementation so the component file
 * stays under the repo's per-file ceiling. Every field here is documented where
 * it changes behaviour; the component reads them all.
 */

import type { SetStateAction } from 'preact/compat';
import type { Attachment } from '@/shared/types';
import type { ApprovalMode } from '@kabmo-labs/kabmo-omp/access-mode';
import type { ComposerModes } from '@/client/components/workspace/chat-timeline/chat-input/modes-props';
import type { WaitingCandidate } from '@/client/components/workspace/chat-timeline/chat-input/WaitingDependencyPicker';

export interface ChatInputProps {
  value: string;
  /**
   * The session this composer writes to, or null on a composer with no session
   * yet (the New Chat modal). Published to the plugin kit as the composer's
   * `scope`, so a plugin knows which conversation its draft belongs to.
   */
  sessionId?: string | null;
  onChange: (v: string) => void;
  onSend: (attachments: Attachment[], options?: { steering?: boolean }) => void;
  isGenerating: boolean;
  onStop?: () => void;
  className?: string;
  disabled?: boolean;
  appSettings?: Record<string, any>;
  attachments?: Attachment[];
  onAttachmentsChange?: (attachments: SetStateAction<Attachment[]>) => void;
  onThinkingLevelChange?: (level: string) => void;
  onModelChange?: (provider: string, modelId: string) => void;
  /**
   * Which harness runs this chat. Absent on a chat that has not spawned, where
   * the picker shows the user's last choice.
   */
  harness?: string;
  /**
   * False once the chat owns its harness (a transcript or a fork). Harness is
   * decided at SPAWN, so the strip is hidden rather than offering a switch the
   * transcript cannot make.
   */
  harnessEditable?: boolean;
  /** Picked a harness for a chat with no transcript yet. */
  onSelectHarness?: (harness: string) => void;
  /** Model last used by the active session (omp `model_change` entry). */
  sessionModel?: { provider: string; modelId: string } | null;
  /** Thinking level last used by the active session (omp `thinking_level_change` entry). */
  sessionThinkingLevel?: string | null;
  rootPath?: string | null;
  /** The chat session's access mode; omit it on a composer whose access
   *  selector is off (the side-question form). */
  accessMode?: ApprovalMode;
  onAccessModeChange?: (mode: ApprovalMode) => void;
  /**
   * Which of the toolbar's selectors render. The side-question composer turns
   * all three off: its child runs on the chat's model and thinking selector and
   * without tools, so a control there would change nothing.
   */
  showModel?: boolean;
  showThinking?: boolean;
  showAccess?: boolean;
  /**
   * Which plan/goal modes the CHAT is in, plus the handlers that change them.
   * Omitted by every composer that does not own a chat turn — the side-question
   * form runs on the parent's modes and must not offer its own, and the New Chat
   * modal has no session to change them on yet.
   */
  modes?: ComposerModes;
  /**
   * Whether the `@` / `/` / `!` / `#` autocomplete runs. Off for the
   * side-question form, which has no file tree, commands or skills to offer —
   * and whose text is never run through the mention translator.
   */
  enablePicker?: boolean;
  /** Overrides the default hint text (the side-question form names its own). */
  placeholder?: string;
  /**
   * `mobile` sizes the composer for a phone: 16px text (iOS Safari zooms the
   * viewport when focusing an input below that), thumb-sized send/stop
   * targets, and Enter-to-newline instead of Enter-to-send.
   */
  variant?: 'desktop' | 'mobile';
  /**
   * px bounds for a composer that must grow inside a card of its own (the New
   * Chat modal). Omitted, the composer grows to `CHAT_COMPOSER_MAX_LINES`
   * lines and scrolls past them — the ceiling is a line count, not px, because
   * iOS renders the same textarea at 16px.
   */
  autoGrow?: { minHeightPx: number; maxHeightPx: number };
  composerModelRef: { current: { provider: string; modelId: string; thinkingLevel: string } | null };
  deferredComposerPickRef?: { current: { provider?: string; modelId?: string; thinkingLevel?: string } | null };
  /**
   * The CHAT-level "a run is in flight" flag (`timelineRunning`), for rows that
   * describe the run rather than this draft — the goal strip and the Stop
   * button. Falls back to `isGenerating`, which is this client's own run: a
   * composer that only knows what it started would show an idle goal and no
   * way to stop a turn, while another tab's run streams — the same
   * disagreement `timelineRunning` exists to prevent.
   */
  chatRunning?: boolean;
  /**
   * Whether the composer offers its stretch control. On for the chat's own
   * composer, which is docked into a column and can afford to cover it; off for
   * a composer whose size the CALLER owns — the New Chat modal has its own
   * maximize (it stretches the card, not the composer), and the side-question
   * form lives inside a panel that is already sized to the answers beside it.
   */
  expandable?: boolean;
  /**
   * The chat has no messages yet. Only the `stage` composer style reads it:
   * an empty session draws a taller draft so the first prompt is not written
   * into a 68px slot in the middle of a blank screen. Every other style — and
   * every caller that omits it — draws the docked shape.
   */
  hero?: boolean;
  /**
   * The reader has scrolled back through the transcript. With an empty draft
   * the composer then gives its height back to the conversation on BOTH
   * layouts (`useComposerCompact`); it returns to full size as soon as the
   * reader reaches the tail, types, or focuses the box. A stretched composer
   * ignores it.
   */
  shrinkWhileReading?: boolean;
  /**
   * "Wait for session": the pick, the sessions that may be waited on, and the
   * setter.
   *
   * The pick defers the NEXT prompt of THIS chat. It reaches the composer in
   * two places — a chat that has not started shows it in its draft row, and
   * every chat with a session shows it in the header row, immediately before
   * the stretch control — so a composer that does not own a chat turn (the New
   * Chat modal, the side-question form) omits it.
   */
  waiting?: {
    value: WaitingCandidate | null;
    candidates: WaitingCandidate[];
    onChange: (candidate: WaitingCandidate | null) => void;
  };
}
