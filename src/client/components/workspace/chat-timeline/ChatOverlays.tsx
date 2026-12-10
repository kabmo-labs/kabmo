/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The chat's modal layer.
 *
 * Every full-screen surface the timeline can raise sits here, so the parent
 * stays a layout shell and each surface's props are declared once. The order is
 * the stacking order: an undo confirmation, the New Chat card, a blocking
 * extension dialog, and the plan review — which is last because it is the only
 * one the AGENT is waiting on, and it must not end up behind a dialog that
 * arrived while the plan was being written.
 */

import type { Attachment, ChatMessageData } from '@/shared/types';
import type { ExtensionUiDialogRequest } from '@kabmo-labs/kabmo-chat/contracts/agent';
import type { ApprovalMode } from '@kabmo-labs/kabmo-omp/access-mode';
import { ExtensionDialog } from '@/client/components/workspace/chat-timeline/tool-renderers/extension-dialog/Lazy';
import { NewChatModal } from '@/client/components/workspace/chat-timeline/NewChatModal';
import { UndoConfirmModal } from '@/client/components/workspace/chat-timeline/UndoConfirmModal';
import { PlanReviewPanel } from '@/client/components/workspace/chat-timeline/plan-review';
import { PromptHistory } from '@/client/components/workspace/chat-timeline/PromptHistory';
import { CopyPicker } from '@/client/components/workspace/chat-timeline/CopyPicker';
import { TranscriptFind } from '@/client/components/workspace/chat-timeline/TranscriptFind';
import { AgentHub } from '@/client/components/workspace/chat-timeline/AgentHub';
import { AnnotateAnswer } from '@/client/components/workspace/chat-timeline/AnnotateAnswer';
import type { ExtensionDialogResponse } from '@/client/components/workspace/chat-timeline/tool-renderers/extension-dialog/Lazy';
import type { PlanReviewState } from '@/client/hooks/chat/timeline/plan-review';
import { useEffect, useState } from 'preact/hooks';
import { subscribeClientSignal } from '@/client/lib/signals';

export interface ChatOverlaysProps {
  pendingUndo: { id: string; content: string } | null;
  undoing: boolean;
  undoError: string | null;
  onCloseUndo: () => void;
  onConfirmUndo: () => void;
  isOmpSession: boolean;

  newChatInitialContent: string | null;
  newChatInitialAttachments: Attachment[];
  /** The source chat's harness, carried onto the new chat's spawn. */
  newChatHarness?: string;
  onCloseNewChat: () => void;
  onSendNewChat: (content: string, attachments: Attachment[], harness?: string) => void;
  appSettings: Record<string, unknown>;
  accessMode: ApprovalMode;
  onAccessModeChange: (mode: ApprovalMode) => void;
  composerModelRef: { current: { provider: string; modelId: string; thinkingLevel: string } | null };

  modalRequest: ExtensionUiDialogRequest | null;
  onRespondToFrame: (request: ExtensionUiDialogRequest, response: ExtensionDialogResponse) => void;

  planReview: PlanReviewState;
  /** Ctrl+R prompt-history picker. */
  sessionId: string | null;
  /** The loaded transcript, for the `/copy` picker. */
  messages: ChatMessageData[];
  promptHistoryOpen: boolean;
  onClosePromptHistory: () => void;
  onPickPrompt: (text: string) => void;
}

export function ChatOverlays({
  pendingUndo,
  undoing,
  undoError,
  onCloseUndo,
  onConfirmUndo,
  isOmpSession,
  newChatInitialContent,
  newChatInitialAttachments,
  newChatHarness,
  onCloseNewChat,
  onSendNewChat,
  appSettings,
  accessMode,
  onAccessModeChange,
  composerModelRef,
  modalRequest,
  onRespondToFrame,
  planReview,
  sessionId,
  messages,
  promptHistoryOpen,
  onClosePromptHistory,
  onPickPrompt,
}: ChatOverlaysProps) {
  const [copyOpen, setCopyOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const [annotateOpen, setAnnotateOpen] = useState(false);

  useEffect(() => subscribeClientSignal('copy-picker-open', (payload) => {
    if (payload.sessionId === sessionId) setCopyOpen(true);
  }), [sessionId]);

  useEffect(() => subscribeClientSignal('transcript-find-open', (payload) => {
    if (payload.sessionId === sessionId) setFindOpen(true);
  }), [sessionId]);

  useEffect(() => subscribeClientSignal('agent-hub-open', (payload) => {
    if (payload.sessionId === sessionId) setHubOpen(true);
  }), [sessionId]);

  useEffect(() => subscribeClientSignal('annotate-open', (payload) => {
    if (payload.sessionId === sessionId) setAnnotateOpen(true);
  }), [sessionId]);

  return (
    <>
      {pendingUndo && (
        <UndoConfirmModal
          isOmpSession={isOmpSession}
          content={pendingUndo.content}
          undoing={undoing}
          error={undoError}
          onClose={onCloseUndo}
          onConfirm={onConfirmUndo}
        />
      )}

      {newChatInitialContent !== null && (
        <NewChatModal
          initialContent={newChatInitialContent}
          initialAttachments={newChatInitialAttachments}
          onClose={onCloseNewChat}
          onSend={(content, attachments) => onSendNewChat(content, attachments, newChatHarness)}
          appSettings={appSettings}
          accessMode={accessMode}
          onAccessModeChange={onAccessModeChange}
          composerModelRef={composerModelRef}
          {...(newChatHarness ? { harness: newChatHarness } : {})}
        />
      )}

      {modalRequest && <ExtensionDialog request={modalRequest} onRespond={onRespondToFrame} />}

      {planReview.proposal && (
        <PlanReviewPanel
          proposal={planReview.proposal}
          deciding={planReview.deciding}
          error={planReview.error}
          onDecide={(choice, feedback) => void planReview.decide(choice, feedback)}
          onDismiss={planReview.dismiss}
        />
      )}

      <PromptHistory
        sessionId={sessionId}
        open={promptHistoryOpen}
        onClose={onClosePromptHistory}
        onPick={onPickPrompt}
      />

      <CopyPicker open={copyOpen} messages={messages} onClose={() => setCopyOpen(false)} />

      <TranscriptFind open={findOpen} messages={messages} onClose={() => setFindOpen(false)} />

      <AgentHub sessionId={sessionId} open={hubOpen} onClose={() => setHubOpen(false)} />

      <AnnotateAnswer
        open={annotateOpen}
        messages={messages}
        onClose={() => setAnnotateOpen(false)}
        onCompose={onPickPrompt}
      />
    </>
  );
}
