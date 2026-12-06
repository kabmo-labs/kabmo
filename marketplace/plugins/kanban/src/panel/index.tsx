/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Kanban panel: the board, its lens chips, and the two sheets.
 *
 * ## What this view is
 *
 * A control surface. A card is a task — a prompt, an agent, a stage — and the
 * board's job is to move it. There is no description, no comments and no
 * labels, because a board that accumulates knowledge stops being read.
 *
 * ## Two writers, one board
 *
 * An agent can move its own cards through the plugin's MCP tools. That write
 * happens in a DIFFERENT process, so the panel cannot learn about it from its own
 * state: it follows the plugin topic, which the server half publishes whenever
 * `cards/` changes. That is why a card can move while this view is open and
 * nothing here polls.
 *
 * ## The lens
 *
 * One board, two lenses: this workspace (the default when one is open) and
 * everything. A card carries the workspace it belongs to, so switching a lens
 * filters rather than moving anything, and a card whose folder is gone is still
 * on the board.
 */

import { useCallback, useMemo, useState } from 'preact/hooks';
import { experimental_useSidebarThreads, usePanelInfo } from '@kabmo-labs/kabmo-ui';
import { Button, LoadingOverlay, PanelToolbar, ResultState, RetryButton, Segmented } from '@kabmo-labs/kabmo-ui/components';

import type { Card, CardSummary, ResolvedAgent, Stage } from '../protocol';
import { useBoard, type Lens } from './use-board';
import { useWrites } from './use-writes';
import { useCatalogs } from './catalogs';
import { StageColumn } from './StageColumn';
import { CardSheet } from './CardSheet';
import { StageSheet } from './StageSheet';
import { useCardDetail } from './use-card-detail';

/** The chips' labels, in order. */
function lensLabel(lens: Lens, counts: Record<Lens, number>): string {
  if (lens === 'all') return `All ${counts.all}`;
  if (lens === 'workspace') return `This workspace ${counts.workspace}`;
  return `Unfiled ${counts.unfiled}`;
}

/** Which stages to draw: hidden ones only while they hold cards. */
export function visibleStages(stages: readonly Stage[], cards: readonly CardSummary[]): Stage[] {
  return stages.filter(
    (stage) => !stage.hidden || cards.some((card) => card.status === stage.id),
  );
}

/** Cards whose stage matches no stage id, shown rather than dropped. */
export function unplacedCards(stages: readonly Stage[], cards: readonly CardSummary[]): CardSummary[] {
  const known = new Set(stages.map((stage) => stage.id));
  return cards.filter((card) => !known.has(card.status));
}

/** The board panel. */
export function KanbanPanel() {
  const board = useBoard();
  const { workspacePath, sessionId } = usePanelInfo();
  const writes = useWrites(board.reload);
  const catalogs = useCatalogs(true);
  const threads = experimental_useSidebarThreads();
  const detail = useCardDetail();
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const [stagesOpen, setStagesOpen] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const sessionStateOf = useCallback(
    (card: CardSummary): 'running' | 'needs-you' | 'idle' | 'none' => {
      if (!card.sessionId) return 'none';
      const thread = threads.threads.find((entry) => entry.id === card.sessionId);
      if (!thread) return 'idle';
      if (thread.awaitingInput) return 'needs-you';
      return thread.isRunning ? 'running' : 'idle';
    },
    [threads.threads],
  );

  // `exists` is checked ONCE here: everything below draws a real board.
  const live = board.snapshot?.exists ? board.snapshot : null;
  const stages = useMemo(
    () => (live ? visibleStages(live.board.stages, board.cards) : []),
    [live, board.cards],
  );
  const unplaced = useMemo(
    () => (live ? unplacedCards(live.board.stages, board.cards) : []),
    [live, board.cards],
  );

  const drop = useCallback(
    async (stageId: string) => {
      const id = draggingId;
      setDraggingId(null);
      setDropTarget(null);
      if (!id) return;
      const card = board.cards.find((entry) => entry.id === id);
      if (!card || card.status === stageId) return;
      const outcome = await writes.moveCard(id, stageId);
      if (!outcome.ok) setNotice(outcome.error);
      else if (outcome.value.next === 'start_work_required') {
        setNotice('Moved. This stage runs a chat — press Start work on the card.');
      }
    },
    [board.cards, draggingId, writes],
  );

  const startWork = useCallback(
    async (card: Card, resolved: ResolvedAgent) => {
      const outcome = await writes.startWork(card, resolved);
      if (!outcome.ok) return { ok: false as const, error: outcome.error };
      setOpenCardId(null);
      return { ok: true as const, value: outcome };
    },
    [writes],
  );

  // The board is the plugin's only surface. Its TITLE is the host's; every
  // state therefore starts below that header instead of drawing another one.
  if (board.isLoading) {
    return <LoadingOverlay label="Reading the board…" />;
  }

  if (board.error) {
    return (
      <ResultState
        tone="error"
        title="Could not read the board."
        description={board.error}
        action={<RetryButton onClick={board.reload} />}
      />
    );
  }

  if (!live) {
    return (
      <ResultState
        title="No board yet."
        description="It will be created in this Kabmo's data directory."
        action={
          <Button variant="primary" onClick={() => void board.createBoard()}>
            Create board
          </Button>
        }
      />
    );
  }

  const openCard = openCardId ? detail.card : null;
  const showWorkspace = board.lens === 'all';

  return (
    <div class="flex h-full min-h-0 w-full bg-paper text-ink">
      <div class="flex flex-col flex-1 min-w-0 min-h-0">
        <PanelToolbar>
          <span class="text-[10px] text-ink/40">{live.cards.length}</span>
          <div class="ml-auto flex items-center gap-1">
              <Segmented
                value={board.lens}
                options={(['all', 'workspace', 'unfiled'] as const).map((lens) => ({
                  value: lens,
                  label: lensLabel(lens, board.counts),
                }))}
                ariaLabel="Lens"
                onChange={(lens) => board.setLens(lens as Lens)}
              />
              <Button size="xs" onClick={() => setStagesOpen(true)}>
                Stages…
              </Button>
              <Button size="xs" onClick={board.reload}>
                Refresh
              </Button>
          </div>
        </PanelToolbar>

        {live.errors.length > 0 ? (
          <ul class="px-2.5 py-1.5 border-b border-ink/10 flex flex-col gap-0.5">
            {live.errors.map((entry) => (
              <li key={entry.path} class="text-[10px] text-[var(--theme-error)] font-mono">
                {entry.path} — {entry.message}
              </li>
            ))}
          </ul>
        ) : null}

        {notice ? (
          <p class="px-2.5 py-1.5 border-b border-ink/10 text-[11px] text-ink/60" role="status">
            {notice}
          </p>
        ) : null}

        <div class="flex-1 min-h-0 overflow-x-auto overflow-y-hidden p-2">
          <div class="flex gap-2 h-full min-h-0">
            {stages.map((stage) => (
              <StageColumn
                key={stage.id}
                stage={stage}
                cards={board.cards.filter((card) => card.status === stage.id)}
                showWorkspace={showWorkspace}
                sessionStateOf={sessionStateOf}
                draggingId={draggingId}
                dropTarget={dropTarget}
                onOpenCard={(id) => {
                  setOpenCardId(id);
                  void detail.load(id);
                }}
                onAddCard={(stageId) => {
                  void writes
                    .createCard({ title: 'New card', status: stageId, workspace: workspacePath })
                    .then((outcome) => {
                      if (outcome.ok) setNotice('Card created. Open it to write the task.');
                      else setNotice(outcome.error);
                    });
                }}
                onDragStart={setDraggingId}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDropTarget(null);
                }}
                onDropOn={(stageId) => void drop(stageId)}
                onDragOver={setDropTarget}
              />
            ))}
            {unplaced.length > 0 ? (
              <StageColumn
                stage={{ id: 'unplaced', label: 'Unplaced', hidden: false, session: false }}
                cards={unplaced}
                showWorkspace={showWorkspace}
                sessionStateOf={sessionStateOf}
                draggingId={draggingId}
                dropTarget={dropTarget}
                onOpenCard={(id) => {
                  setOpenCardId(id);
                  void detail.load(id);
                }}
                onAddCard={() => undefined}
                onDragStart={setDraggingId}
                onDragEnd={() => setDraggingId(null)}
                onDropOn={(stageId) => void drop(stageId)}
                onDragOver={setDropTarget}
              />
            ) : null}
          </div>
        </div>
      </div>

      {openCard ? (
        <CardSheet
          card={openCard}
          stages={live.board.stages}
          board={{ defaults: live.board.defaults as Record<string, unknown>, stages: live.board.stages }}
          catalogs={catalogs}
          activeSessionId={sessionId}
          sessionState={sessionStateOf({
            ...openCard,
            hasPrompt: openCard.task.prompt.length > 0,
            imageCount: openCard.task.images.length,
          })}
          onClose={() => setOpenCardId(null)}
          onSave={async (patch, base) => {
            const outcome = await writes.updateCard(openCard.id, patch, base);
            if (outcome.ok) void detail.load(openCard.id);
            return outcome;
          }}
          onMove={async (status, base) => {
            const outcome = await writes.moveCard(openCard.id, status, base);
            if (outcome.ok) void detail.load(openCard.id);
            return outcome;
          }}
          onDelete={async () => {
            const outcome = await writes.deleteCard(openCard.id);
            if (outcome.ok) setOpenCardId(null);
            return outcome;
          }}
          onStartWork={startWork}
          onLinkSession={async (linkId) => {
            const outcome = await writes.linkSession(openCard.id, linkId);
            if (outcome.ok) void detail.load(openCard.id);
            return outcome;
          }}
        />
      ) : null}

      {stagesOpen ? (
        <StageSheet
          board={live.board}
          catalogs={catalogs}
          onClose={() => setStagesOpen(false)}
          onSave={async (next) => {
            const outcome = await writes.saveStages(next);
            if (outcome.ok) board.reload();
            return outcome;
          }}
          onSaveDefaults={async (next) => {
            const outcome = await writes.saveDefaults(next);
            if (outcome.ok) board.reload();
            return outcome;
          }}
        />
      ) : null}
    </div>
  );
}
