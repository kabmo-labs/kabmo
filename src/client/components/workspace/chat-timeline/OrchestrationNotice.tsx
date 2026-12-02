/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The card a Kabmo-injected orchestrator prompt wears in the timeline.
 *
 * A delegating message and a worker brief reach omp as `role: "user"` turns,
 * because that is the only channel Kabmo can inject through. Drawn as bubbles
 * they are indistinguishable from something the operator typed: a 1 KB
 * orchestration contract with shell heredocs, a worker preamble quoting its own
 * session id. Both belong to Kabmo, so they get a labelled card instead.
 *
 * The CONTRACT is header-only: the operator sees which turn delegated and how
 * many workers, never the heredoc or its spawn commands. A worker brief keeps
 * its collapse control. A child outcome is not drawn here at all — `UserTurn`
 * hands it to `SystemNotice` as Markdown (`childOutcomeMarkdown`).
 *
 * The OPERATOR'S OWN WORDS still render as their bubble (`UserTurn` splits the
 * envelope's trailing text out); this card only ever holds the injected half.
 */

import { useMemo, useState } from 'preact/hooks';
import { ArrowRightLeft, ChevronDown, Workflow } from 'lucide-preact';
import { MarkdownRenderer } from '@/client/components/common/MarkdownRenderer';
import { transcriptGutter } from '@/shared/lib/chat/timeline/gutter';
import { blockChrome } from '@/shared/lib/chat/timeline/block-chrome';
import { useToolRenderMode } from '@/client/hooks/chat/timeline/tool-render-mode';
import type { OrchestrationBlock } from '@kabmo-labs/kabmo-app-contracts/notice';

/** The two injected prompts this card still draws. */
export type TimelineNoticeBlock = Omit<OrchestrationBlock, 'kind'> & { kind: 'contract' | 'worker' };

/** Narrow an envelope for the card; an outcome belongs to `SystemNotice`. */
export function isTimelineNoticeBlock(block: OrchestrationBlock): block is TimelineNoticeBlock {
  return block.kind !== 'outcome';
}

const KIND_LABEL: Record<TimelineNoticeBlock['kind'], string> = {
  contract: 'Orchestration',
  worker: 'Dispatched worker',
};

const KIND_ICON: Record<TimelineNoticeBlock['kind'], typeof Workflow> = {
  contract: Workflow,
  worker: ArrowRightLeft,
};

/** The first line of the TASK section: a brief's whole point is what it says
 *  there, not the shell preamble above it. */
function workerSubtitle(body: string): string {
  const task = body.split(/\r?\nTASK\r?\n/)[1]?.trim() ?? '';
  const first = task.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
  return first ?? 'No task text';
}

export interface OrchestrationNoticeProps {
  block: TimelineNoticeBlock;
  /** Phone layout: the card's frame is the timeline gutter itself. */
  isMobile?: boolean;
}

export function OrchestrationNotice({ block, isMobile = false }: OrchestrationNoticeProps) {
  const mode = useToolRenderMode();
  const chrome = blockChrome(mode);
  const [open, setOpen] = useState(false);
  const contract = block.kind === 'contract';
  const Icon = KIND_ICON[block.kind];
  const subtitle = useMemo(() => {
    if (!contract) return workerSubtitle(block.body);
    const count = block.body.match(/--harness\s+\S+/g)?.length ?? 0;
    return count === 1 ? '1 worker' : `${count} workers`;
  }, [block, contract]);
  const showSubtitle = contract || !open;

  const headerInner = (
    <>
      <span className={`${chrome.icon} bg-ink/8 text-ink/70`}>
        <Icon size={13} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex flex-wrap items-center gap-2">
          <span className="truncate text-[12px] font-semibold tracking-tight text-ink">
            {KIND_LABEL[block.kind]}
          </span>
          <span className="rounded bg-ink/5 px-1.5 py-0.2 font-mono text-[10px] text-ink/60">
            Kabmo
          </span>
        </span>
        {showSubtitle && subtitle && (
          <span className="truncate font-mono text-[10.5px] text-ink/45" title={subtitle}>
            {subtitle}
          </span>
        )}
      </span>
    </>
  );

  return (
    <div className={`${transcriptGutter(isMobile)} text-[12px] text-ink select-text ${chrome.root}`}>
      {/* The rail is drawn once per TURN by `TurnRail`; this block only places
          its node, exactly as the notice card does. */}
      {mode === 'trace' && <span aria-hidden="true" className={chrome.node} />}
      <div className={chrome.frame || undefined}>
        {contract ? (
          <div className={chrome.header}>{headerInner}</div>
        ) : (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            className={`${chrome.header} cursor-pointer hover:bg-ink/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20`}
          >
            {headerInner}
            <ChevronDown
              size={14}
              className={`shrink-0 text-ink/35 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </button>
        )}

        {!contract && open && (
          <div className={chrome.body}>
            <div className="rounded-lg border border-ink/8 bg-paper p-3 text-[11.5px] leading-relaxed text-ink/85">
              <MarkdownRenderer content={block.body} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
