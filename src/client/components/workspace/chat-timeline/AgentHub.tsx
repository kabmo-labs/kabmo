/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Agent Hub: every subagent this session ran, live and finished.
 *
 * The transcript's roster rows answer "what is running now"; this is the
 * roster view omp opens with `/hub` — a filterable list with each agent's task,
 * model, tokens, cost and current tool. Selecting a row opens its transcript
 * through the same `omp:view-subagent` event the sidebar uses.
 *
 * Revive is deliberately absent: omp exposes `steer_subagent` and
 * `cancel_subagent` over RPC but no revive verb, and a button that could not
 * act would be worse than no button.
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Bot, Loader2, Search, X } from 'lucide-preact';
import type { SubagentInfo } from '@kabmo-labs/kabmo-omp/contracts/subagent';
import { useSubagentRoster } from '@/client/hooks/chat/subagents/roster';

interface AgentHubProps {
  sessionId: string | null;
  open: boolean;
  onClose: () => void;
}

type Filter = 'all' | 'running' | 'failed' | 'done';

const STATUS_LABEL: Record<SubagentInfo['status'], string> = {
  started: 'running',
  completed: 'done',
  failed: 'failed',
  aborted: 'aborted',
};

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'running', label: 'Running' },
  { id: 'failed', label: 'Failed' },
  { id: 'done', label: 'Done' },
];

function matchesFilter(subagent: SubagentInfo, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'running') return subagent.status === 'started';
  if (filter === 'failed') return subagent.status === 'failed' || subagent.status === 'aborted';
  return subagent.status === 'completed';
}

function taskOf(subagent: SubagentInfo): string {
  const raw = subagent.progress?.task ?? subagent.task ?? subagent.progress?.assignment ?? subagent.assignment
    ?? subagent.progress?.description ?? subagent.description ?? '';
  return raw.replace(/\$0(\.00*)?/g, '').trim();
}

function money(value: number | undefined): string | null {
  if (typeof value !== 'number' || value <= 0) return null;
  return `$${value < 0.01 ? value.toFixed(4) : value.toFixed(2)}`;
}

function elapsed(subagent: SubagentInfo): string | null {
  const ms = subagent.progress?.durationMs;
  if (typeof ms !== 'number' || ms <= 0) return null;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function AgentHub({ sessionId, open, onClose }: AgentHubProps) {
  const roster = useSubagentRoster(sessionId ?? '', true, open && Boolean(sessionId));
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      setFilter('all');
    }
  }, [open]);

  useEffect(() => {
    const win = globalThis.window;
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => win.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return roster.subagents.filter((subagent) => {
      if (!matchesFilter(subagent, filter)) return false;
      if (!needle) return true;
      return `${subagent.agent} ${taskOf(subagent)} ${subagent.progress?.resolvedModel ?? ''}`
        .toLowerCase()
        .includes(needle);
    });
  }, [roster.subagents, filter, query]);

  const aggregate = useMemo(() => {
    let running = 0;
    let tokens = 0;
    let cost = 0;
    for (const subagent of roster.subagents) {
      if (subagent.status === 'started') running += 1;
      tokens += subagent.progress?.tokens ?? 0;
      cost += subagent.progress?.cost ?? 0;
    }
    return { running, tokens, cost };
  }, [roster.subagents]);

  if (!open) return null;

  const openSubagent = (subagent: SubagentInfo) => {
    if (!sessionId) return;
    window.dispatchEvent(new CustomEvent('omp:view-subagent', { detail: { sessionId, subagent } }));
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center modal-scrim presence-fade p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Agent Hub"
        className="glass-overlay flex h-[min(82vh,720px)] w-[min(94vw,760px)] flex-col overflow-hidden rounded-xl border border-ink/20 bg-paper shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-ink/10 px-4 py-2.5">
          <Bot size={15} className="shrink-0 text-ink/70" />
          <h2 className="text-[13px] font-semibold text-ink">Agent Hub</h2>
          <span className="rounded bg-ink/10 px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide text-ink/60">
            {roster.subagents.length} agent{roster.subagents.length === 1 ? '' : 's'}
          </span>
          <span className="ml-auto flex items-center gap-3 text-[10.5px] font-mono text-ink/50">
            <span>{aggregate.running} running</span>
            <span>{aggregate.tokens.toLocaleString()} tok</span>
            {aggregate.cost > 0 && <span>{money(aggregate.cost)}</span>}
          </span>
          <button
            type="button"
            aria-label="Close Agent Hub"
            onClick={onClose}
            className="rounded p-1 text-ink/60 hover:bg-ink/5 hover:text-ink"
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-ink/10 px-3 py-2">
          {FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-pressed={filter === entry.id}
              onClick={() => setFilter(entry.id)}
              className={`rounded border px-2 py-1 text-[11px] transition-colors ${
                filter === entry.id ? 'border-ink/30 bg-ink/10 text-ink' : 'border-ink/10 text-ink/60 hover:bg-ink/5 hover:text-ink'
              }`}
            >
              {entry.label}
            </button>
          ))}
          <label className="ml-auto flex min-w-[160px] flex-1 items-center gap-1.5 rounded border border-ink/15 px-2 py-1 text-[11px] text-ink/60 focus-within:border-ink/35">
            <Search size={12} className="shrink-0" />
            <input
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
              placeholder="Filter by agent, task or model"
              aria-label="Filter agents"
              className="min-w-0 flex-1 bg-transparent text-[11.5px] text-ink outline-none placeholder:text-ink/35"
            />
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-overlay-container p-2">
          {roster.isLoading && roster.subagents.length === 0 && (
            <div className="flex h-full items-center justify-center gap-2 text-[12px] text-ink/50">
              <Loader2 size={14} className="animate-spin" /> Reading subagents…
            </div>
          )}
          {!roster.isLoading && visible.length === 0 && (
            <div className="flex h-full items-center justify-center text-[12px] text-ink/45">
              {roster.subagents.length === 0 ? 'No subagents ran in this session.' : 'No agent matches.'}
            </div>
          )}
          <ul role="list" className="space-y-1">
            {visible.map((subagent) => {
              const progress = subagent.progress;
              const model = progress?.resolvedModel ?? subagent.modelRole ?? subagent.agent;
              const cost = money(progress?.cost);
              const age = elapsed(subagent);
              const current = progress?.currentTool
                ? `${progress.currentTool}${progress.currentToolArgs ? ` ${progress.currentToolArgs}` : ''}`
                : progress?.lastIntent;
              return (
                <li key={subagent.id}>
                  <button
                    type="button"
                    onClick={() => openSubagent(subagent)}
                    className="flex w-full items-start gap-2.5 rounded-lg border border-ink/10 px-2.5 py-2 text-left transition-colors hover:border-ink/25 hover:bg-ink/5"
                  >
                    <span
                      aria-label={STATUS_LABEL[subagent.status]}
                      className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                        subagent.status === 'started'
                          ? 'bg-ink/70'
                          : subagent.status === 'failed' || subagent.status === 'aborted'
                            ? 'bg-error'
                            : 'bg-ink/25'
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[12px] font-semibold text-ink">{subagent.agent}</span>
                        <span className="rounded bg-ink/10 px-1 text-[9.5px] font-mono uppercase tracking-wide text-ink/55">
                          {STATUS_LABEL[subagent.status]}
                        </span>
                        <span className="text-[10.5px] text-ink/45">{model}</span>
                        {age && <span className="text-[10.5px] font-mono text-ink/40">{age}</span>}
                        {cost && <span className="text-[10.5px] font-mono text-ink/40">{cost}</span>}
                        {typeof progress?.tokens === 'number' && progress.tokens > 0 && (
                          <span className="text-[10.5px] font-mono text-ink/40">
                            {progress.tokens.toLocaleString()} tok
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] leading-snug text-ink/70">
                        {taskOf(subagent) || '(no task recorded)'}
                      </span>
                      {current && (
                        <span className="mt-0.5 block truncate font-mono text-[10.5px] text-ink/45">
                          {progress?.currentTool ? '▸ ' : ''}{current}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>,
    document.body,
  );
}