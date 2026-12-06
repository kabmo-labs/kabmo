import { ArrowDown } from 'lucide-preact';
import { MessageList } from '@/client/components/workspace/chat-timeline/MessageList';
import type { TimelineRowWindow } from '@/client/hooks/chat/timeline/row-window';
import { MinimapShortcuts } from '@/client/components/workspace/chat-timeline/MinimapShortcuts';
import { MobileTurnJump } from '@/client/components/workspace/chat-timeline/MobileTurnJump';
import { LoadingOlderIndicator } from '@/client/components/workspace/chat-timeline/SessionSkeleton';
import { OrphanAsks } from '@/client/components/workspace/chat-timeline/tool-renderers/ask-panel/OrphanAsks';
import { ColumnResizeHandle } from '@/client/components/workspace/chat-timeline/ColumnResizeHandle';
import { useSessionChanges } from '@/client/hooks/chat/timeline/session-changes';
import { useShowChangedFiles } from '@/client/hooks/chat/timeline/changed-files-setting';
import type { Attachment, ChatMessageData, UserTurnRef } from '@/shared/types';
import type { ForkAnchorRole } from '@/shared/lib/chat/timeline/fork-anchor';

interface TimelineBodyProps {
  isMobile: boolean;
  /** Every user turn of the session (full history), for the jump rail. */
  userTurns: UserTurnRef[];
  /** A jump is paging history to reach the clicked turn. */
  jumpingTurn: boolean;
  onJumpTurn: (turn: UserTurnRef) => void;
  /** Ref callback for the scroller: keeps `scrollRef` current and publishes
   *  the node so subscribers re-attach when the surface is swapped. */
  scrollNodeRef: (node: HTMLDivElement | null) => void;
  contentRef: (node: HTMLDivElement | null) => void;
  handleScroll: () => void;
  loadingOlder: boolean;
  hasMore: boolean;
  loadOlderError: boolean;
  loadOlder: () => void;
  messages: ChatMessageData[];
  isGenerating: boolean;
  provider?: string;
  providerNames?: Record<string, string>;
  modelName?: string;
  modelNames?: Record<string, string>;
  thinkingLevel?: string;
  /** The harness that produced these runs; names the agent in each run footer. */
  harness?: string;
  onUndo: (id: string, content?: string) => void;
  onRetry: (id: string) => void;
  onNewChat: (content: string, attachments?: Attachment[]) => void;
  onFork?: (msgId: string, role: ForkAnchorRole) => void;
  showScrollBottom: boolean;
  jumpToBottom: (behavior?: ScrollBehavior) => void;
  /** Which rows of `messages` are mounted (see `useTimelineRowWindow`). */
  rowWindow: TimelineRowWindow;
  /** Session id the journal diff tabs read from. */
  sessionId?: string;
}

/**
 * Scrollable timeline body: the jump-to-turn control (the rail on desktop,
 * the tap-sized turn list on mobile), the history paging affordance, the
 * ordered message rows, and the scroll-to-bottom button. Split out of
 * ChatTimeline so the parent stays a pure layout shell.
 */
export function TimelineBody({
  isMobile,
  userTurns,
  jumpingTurn,
  onJumpTurn,
  scrollNodeRef,
  contentRef,
  handleScroll,
  loadingOlder,
  hasMore,
  loadOlderError,
  loadOlder,
  messages,
  isGenerating,
  provider,
  providerNames,
  modelName,
  modelNames,
  thinkingLevel,
  harness,
  onUndo,
  onRetry,
  onNewChat,
  onFork,
  showScrollBottom,
  jumpToBottom,
  rowWindow,
  sessionId,
}: TimelineBodyProps) {
  // The agent's own change journal, for the per-run file list above each
  // footer. Read once a run settles; a session with no journal (older omp)
  // answers an empty list and the summary simply does not render. The setting
  // gates the read too, so turning the list off costs no request.
  const showChangedFiles = useShowChangedFiles();
  const records = useSessionChanges(sessionId ?? null, isGenerating, showChangedFiles);
  return (
    <>
      {/* Jump to a user turn. The rail is desktop's form — one 1px line per
          turn, previewed on hover — so a phone gets the tap-sized list of the
          same turns instead. */}
      {isMobile ? (
        <MobileTurnJump turns={userTurns} jumping={jumpingTurn} onJumpTurn={onJumpTurn} />
      ) : (
        <MinimapShortcuts turns={userTurns} jumping={jumpingTurn} onJumpTurn={onJumpTurn} />
      )}

      {/* The column's edge. Rendered here, outside the scroller, so the grip
          does not scroll away with the transcript and so its offset is measured
          against the surface that centres the column. */}
      <ColumnResizeHandle isMobile={isMobile} />

      {/* Timeline Body */}
      <div
        ref={scrollNodeRef}
        data-chat-scroller=""
        onScroll={handleScroll}
        className={`flex-1 scrollbar-overlay-container overscroll-contain scroll-smooth overflow-x-hidden ${
          isMobile ? 'pl-4 pr-3 py-3 pb-8' : 'p-4 pb-10'
        }`}
      >
        <div ref={contentRef} className="chat-column">
          {(loadingOlder || hasMore || loadOlderError) && (
            <div className="pb-1">
              {loadingOlder
                ? <LoadingOlderIndicator />
                : (
                  <button
                    type="button"
                    onClick={loadOlder}
                    className={`block mx-auto px-3 py-1 rounded-full border text-[11px] font-mono transition-colors ${loadOlderError
                      ? 'border-error/40 text-error-text hover:border-error'
                      : 'border-ink/15 text-ink/50 hover:text-ink hover:border-ink/30'}`}
                  >
                    {loadOlderError ? 'Failed to load — retry' : 'Load earlier messages'}
                  </button>
                )}
            </div>
          )}
          <MessageList
            messages={messages}
            isGenerating={isGenerating}
            provider={provider}
            providerNames={providerNames}
            modelName={modelName}
            modelNames={modelNames}
            thinkingLevel={thinkingLevel}
            {...(harness ? { harness } : {})}
            onUndo={onUndo}
            onRetry={onRetry}
            onNewChat={onNewChat}
            onFork={onFork}
            isMobile={isMobile}
            rowWindow={rowWindow}
            sessionId={sessionId}
            changeRecords={records}
          />
          {/* An ask whose tool card this client cannot see (a subagent's, an
              extension's own dialog, a call outside the loaded window) still
              blocks the agent. It renders HERE, as the last row of the
              conversation, never as a modal over it. */}
          <OrphanAsks />
        </div>
      </div>

      {/* Scroll to bottom button */}
      {showScrollBottom && (
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 z-20">
          <button
            onClick={() => jumpToBottom('smooth')}
            className="flex items-center justify-center w-8 h-8 rounded-full border border-ink/20 bg-paper text-ink/60 hover:text-ink hover:bg-ink/5 transition-all shadow-sm"
            title="Scroll to bottom"
          >
            <ArrowDown size={16} />
          </button>
        </div>
      )}
    </>
  );
}
