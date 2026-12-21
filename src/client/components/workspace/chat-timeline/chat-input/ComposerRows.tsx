/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's five rows, built once and handed to `ComposerFrame`.
 *
 * Every row is ALWAYS constructed here — the frame decides only their ORDER,
 * never whether they exist. That split is what makes "a style cannot drop a
 * control" a property of the code rather than of a reviewer's attention.
 *
 * Split out of `ChatInput` for the per-file ceiling: the composer owns state
 * (draft, attachments, expansion, compact, voice, pipeline) and this file owns
 * the markup those states produce.
 */

import type { ClipboardEvent, RefObject } from 'preact/compat';
import type { ComponentChildren } from 'preact';
import type { AIModelOption, Attachment } from '@/shared/types';
import type { ApprovalMode } from '@kabmo-labs/kabmo-omp/access-mode';
import type { ComposerRow } from '@/shared/lib/chat/composer/style';
import type { ComposerModes } from '@/client/components/workspace/chat-timeline/chat-input/modes-props';
import type { WaitingCandidate } from '@/client/components/workspace/chat-timeline/chat-input/WaitingDependencyPicker';
import type { ComposerPickerPlacement } from '@/client/components/common/ComposerPicker';
import { AttachmentToolbar } from '@/client/components/workspace/chat-timeline/chat-input/AttachmentToolbar';
import { ComposerNotice } from '@/client/components/workspace/chat-timeline/chat-input/ComposerNotice';
import { ComposerTextarea } from '@/client/components/common/ComposerTextarea';
import { ComposerToolbar } from '@/client/components/workspace/chat-timeline/chat-input/Toolbar';
import { SendButton } from '@/client/components/workspace/chat-timeline/chat-input/SendButton';
import { VoiceNotice } from '@/client/components/workspace/chat-timeline/chat-input/VoiceNotice';

export interface ComposerRowsInput {
  /** Textarea sizing from `composerExpansion` (the style's own pixels are CSS). */
  textareaClass: string;
  wrapperClass: string;
  pickerPlacement: ComposerPickerPlacement;

  attachments: Attachment[];
  onFilesSelected: (files: File[]) => void;
  onRemoveAttachment: (id: string) => void;
  modes?: ComposerModes;
  onOpenGoal: () => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
  compact: boolean;
  onExpandComposer: () => void;

  notice: string | null;
  dismissNotice: () => void;

  value: string;
  onChange: (value: string) => void;
  submit: (options?: { steering?: boolean }) => void;
  sendDisabled: boolean;
  disabled: boolean;
  appSettings?: Record<string, any>;
  rootPath?: string | null;
  /** The open chat, so `/` asks its own agent for the command list. */
  sessionId?: string | null;
  enablePicker?: boolean;
  placeholder?: string;
  onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
  variant: 'desktop' | 'mobile';
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onTextareaReady: (element: HTMLTextAreaElement | null) => void;

  voiceStatus: Parameters<typeof VoiceNotice>[0]['status'];
  voiceError: string | null;

  isMobile: boolean;
  selectedModel: AIModelOption | null;
  onSelectModel: (model: AIModelOption) => void;
  thinkingLevels: string[];
  currentThinking: string;
  onSelectThinking: (level: string) => void;
  onThinkingLevelChange?: (level: string) => void;
  isGenerating: boolean;
  chatRunning?: boolean;
  onStop?: () => void;
  accessMode?: ApprovalMode;
  onSelectAccess?: (mode: ApprovalMode) => void;
  showModel?: boolean;
  showThinking?: boolean;
  showAccess?: boolean;
  voiceSupported?: boolean;
  voiceListening?: boolean;
  voiceBusy?: boolean;
  /** Engine + language, for the mic's tooltip. */
  voiceHint?: string;
  onVoiceToggle?: () => void;
  /** "Wait for session": the pick and the sessions it may name. */
  waiting?: {
    value: WaitingCandidate | null;
    candidates: WaitingCandidate[];
    onChange: (candidate: WaitingCandidate | null) => void;
  };
  /** Which harness runs this chat, and whether the strip is drawn at all. */
  harness?: string;
  harnessEditable?: boolean;
  onSelectHarness?: (harness: string) => void;
}

export function composerRows({
  textareaClass,
  wrapperClass,
  pickerPlacement,
  ...input
}: ComposerRowsInput): Record<ComposerRow, ComponentChildren> {
  const draft = (
    <ComposerTextarea
      value={input.value}
      onChange={input.onChange}
      onSend={input.submit}
      disabled={input.disabled}
      appSettings={input.appSettings}
      rootPath={input.rootPath}
      sessionId={input.sessionId ?? null}
      {...(input.harness ? { harness: input.harness } : {})}
      enablePicker={input.enablePicker}
      placement={pickerPlacement}
      // On a phone the textarea shares its row with the mic, so it is the
      // member that gives up width; the mic itself never shrinks.
      wrapperClassName={`${wrapperClass}${input.isMobile ? ' flex-1 min-w-0' : ''}`}
      placeholder={input.placeholder}
      className={`composer-draft w-full bg-transparent border-none focus:outline-none resize-none text-ink placeholder-ink/40 disabled:opacity-50 disabled:cursor-not-allowed ${textareaClass}`}
      onPaste={input.onPaste}
      variant={input.variant}
      textareaRef={input.textareaRef}
      onReady={input.onTextareaReady}
    />
  );

  // While a run is in flight the phone swaps the action pair: Stop takes the
  // toolbar's bottom-right corner and Send moves to the draft row's right slot.
  // Like the toolbar, this follows the chat-level "a run is in flight" flag; a
  // composer with no Stop handler of its own (the New Chat modal) draws neither
  // here and keeps Send in the toolbar.
  const phoneQueueSend = input.isMobile && !input.compact && Boolean(input.onStop) && (input.chatRunning ?? input.isGenerating);

  return {
    attachments: (
      <AttachmentToolbar
        attachments={input.attachments}
        onFilesSelected={input.onFilesSelected}
        onRemove={input.onRemoveAttachment}
        // The phone hosts the mode toggles here; the desktop keeps them in the
        // bottom toolbar, which has room. `showAccess` gates both hosts — the
        // APPROVAL capability does not, because Goal is Kabmo-owned and runs on
        // an agent that never asks for permission.
        modes={input.isMobile && input.showAccess ? input.modes : undefined}
        onOpenGoal={input.onOpenGoal}
        // Only the chat's own composer stretches; a caller that owns its size
        // (the New Chat modal) gets no control and cannot be stretched.
        expanded={input.onToggleExpand ? input.expanded : undefined}
        onToggleExpand={input.onToggleExpand}
        compact={input.compact}
        onExpandComposer={input.onExpandComposer}
        // One verdict for the whole card: the same flag that put the mode
        // toggles in this row also strips their labels.
        iconOnly={input.isMobile}
        {...(input.waiting ? { waiting: input.waiting } : {})}
      />
    ),

    notice: (
      <ComposerNotice
        notice={input.notice}
        modeError={input.modes?.error}
        onDismissNotice={input.dismissNotice}
        onDismissModeError={input.modes?.clearError}
      />
    ),

    // Not rendered at all while compact: the reader gets the transcript's
    // height back by removing the box, not by shrinking it, and the attachment
    // row then carries the "Type here" target that brings it back. A `h-0` box
    // would keep a focusable element with no pixels.
    //
    // While a run is in flight the phone's SEND lives HERE, in the slot Stop
    // used to occupy — right of the textarea, above the toolbar where Stop now
    // sits in the bottom-right corner. The mic sits in the toolbar.
    draft: input.compact ? null : input.isMobile ? (
      // `items-stretch` (the flex default) is load-bearing: the draft's wrapper
      // is the flex member that owns the leftover height of a STRETCHED card,
      // and `items-end` sized it to its content instead — so the textarea's
      // `h-full` resolved against an auto-height parent and the full-screen
      // phone composer kept its docked 68px box at the top. The Send button
      // opts out with its own `self-end`, which keeps it on Stop's column at
      // the bottom without stretching its 32px touch target to the row's
      // height.
      <div className="flex flex-1 min-h-0">
        {draft}
        {phoneQueueSend ? (
          <SendButton
            onSend={() => input.submit()}
            sendDisabled={input.sendDisabled}
            inFlight
            isMobile
            // `mr-3` is the toolbar's own `px-3`: the button's right edge then
            // sits on Stop's, one column down, instead of 4px past it.
            className="mb-2 mr-3 self-end"
          />
        ) : null}
      </div>
    ) : draft,

    // Dictation progress / failure, beside the toolbar that owns the mic.
    voice: <VoiceNotice status={input.voiceStatus} error={input.voiceError} />,

    toolbar: (
      <ComposerToolbar
        isMobile={input.isMobile}
        selectedModel={input.selectedModel}
        onSelectModel={input.onSelectModel}
        thinkingLevels={input.thinkingLevels}
        currentThinking={input.currentThinking}
        onSelectThinking={input.onSelectThinking}
        onThinkingLevelChange={input.onThinkingLevelChange}
        isGenerating={input.isGenerating}
        chatRunning={input.chatRunning}
        phoneSendInDraft={phoneQueueSend}
        onStop={input.onStop}
        onSend={() => input.submit()}
        sendDisabled={input.sendDisabled}
        accessMode={input.accessMode}
        onSelectAccess={input.onSelectAccess}
        showModel={input.showModel}
        showThinking={input.showThinking}
        showAccess={input.showAccess}
        modes={input.modes}
        onOpenGoal={input.onOpenGoal}
        voiceSupported={input.voiceSupported}
        voiceListening={input.voiceListening}
        voiceBusy={input.voiceBusy}
        voiceHint={input.voiceHint}
        onVoiceToggle={input.onVoiceToggle}
        text={input.value}
        harness={input.harness}
        harnessEditable={input.harnessEditable}
        onSelectHarness={input.onSelectHarness}
      />
    ),
  };
}
