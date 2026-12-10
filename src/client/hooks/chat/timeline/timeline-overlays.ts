/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The chat's overlay state, split from the render shell so `ChatTimeline`
 * stays a layout: ask frames, the New Chat card, the undo confirmation, and the
 * session-tree URL + context-reset signal.
 *
 * These four share no data with the transcript body, and the timeline was
 * carrying their wiring inline before the tree added another import to the
 * component. Their only output is props for `ChatOverlays`.
 */

import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import type { ExtensionUiDialogRequest } from '@kabmo-labs/kabmo-chat/contracts/agent';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';
import { splitAskFrames } from '@/client/hooks/chat/timeline/ask-frames';
import { useNewChatOpen } from '@/client/hooks/chat/timeline/new-chat-open';
import { useUndoConfirmation } from '@/client/hooks/chat/timeline/undo-confirmation';
import { useSearchParams } from '@/client/lib/router/search-params';
import { subscribeClientSignal } from '@/client/lib/signals';
import type { AskFramesHandle } from '@/client/hooks/chat/timeline/ask-frames-context';
import type { ExtensionDialogResponse } from '@/client/components/workspace/chat-timeline/tool-renderers/extension-dialog/Lazy';
import type { WorkspaceFolderData } from '@/shared/types';

interface TimelineOverlaysDeps {
  sessionId: string | null;
  sessionLoading: boolean;
  localMessages: ChatMessageData[];
  extensionDialogs: unknown[];
  folders: WorkspaceFolderData[];
  selectedFolderId: number | null;
  harness?: string | null;
  respondToExtensionUi: (request: ExtensionUiDialogRequest, response: ExtensionDialogResponse) => Promise<void>;
  resolveExtensionDialog: (id: string) => void;
  handleUndo: (msgId: string, content?: string) => Promise<boolean>;
  reloadMessages: (leafId?: string | null) => void;
  setInputValue: (value: string) => void;
}

export function useTimelineOverlays(deps: TimelineOverlaysDeps) {
  const {
    sessionId, sessionLoading, localMessages, extensionDialogs,
    folders, selectedFolderId, harness, respondToExtensionUi, resolveExtensionDialog,
    handleUndo, reloadMessages, setInputValue,
  } = deps;

  const { framesByTool, looseByTool, orphanAsks, formByTool, modalRequest } = useMemo(
    () => splitAskFrames(localMessages, extensionDialogs as never, !sessionLoading),
    [localMessages, extensionDialogs, sessionLoading],
  );
  const respondToFrame = useCallback((request: ExtensionUiDialogRequest, response: ExtensionDialogResponse) => {
    void respondToExtensionUi(request, response);
    resolveExtensionDialog(request.id);
  }, [respondToExtensionUi, resolveExtensionDialog]);
  const askFrames = useMemo<AskFramesHandle>(
    () => ({ framesByTool, looseByTool, orphanAsks, formByTool, harness: harness ?? undefined, respond: respondToFrame }),
    [framesByTool, looseByTool, orphanAsks, formByTool, harness, respondToFrame],
  );

  const newChat = useNewChatOpen({
    folders,
    sessionId,
    selectedFolderId,
    ...(harness ? { harness } : {}),
  });
  const undo = useUndoConfirmation(handleUndo);
  const [searchParams, setSearchParams] = useSearchParams();
  const treeOpen = searchParams.get('tree') === '1';
  const closeTree = useCallback(() => {
    setSearchParams((prev) => {
      prev.delete('tree');
      return prev;
    }, { replace: true });
  }, [setSearchParams]);

  const [promptHistoryOpen, setPromptHistoryOpen] = useState(false);

  useEffect(() => subscribeClientSignal('session-tree-open', (payload) => {
    if (payload.sessionId !== sessionId) return;
    setSearchParams((prev) => {
      prev.set('tree', '1');
      return prev;
    }, { replace: true });
  }), [sessionId, setSearchParams]);

  useEffect(() => subscribeClientSignal('prompt-history-open', (payload) => {
    if (payload.sessionId === sessionId) setPromptHistoryOpen(true);
  }), [sessionId]);

  useEffect(() => subscribeClientSignal('session-context-changed', (payload) => {
    if (sessionId && payload.sessionId === sessionId) reloadMessages();
  }), [sessionId, reloadMessages]);

  const moveTreeLeaf = useCallback((leafId: string | null, editorText?: string) => {
    if (editorText) setInputValue(editorText);
    reloadMessages(leafId);
  }, [reloadMessages, setInputValue]);

  const closePromptHistory = useCallback(() => setPromptHistoryOpen(false), []);

  return {
    askFrames,
    modalRequest,
    respondToFrame,
    newChat,
    undo,
    searchParams,
    setSearchParams,
    treeOpen,
    closeTree,
    moveTreeLeaf,
    promptHistoryOpen,
    closePromptHistory,
  };
}