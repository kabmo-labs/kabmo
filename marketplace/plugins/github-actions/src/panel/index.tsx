/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Runs panel.
 *
 * Three things it deliberately does NOT own:
 *
 * - **The repository.** `useRepoScope()` is the pick the Files, Search, Source
 *   Control, Terminal and Forge panels share, so switching repos anywhere moves
 *   this panel too. A private pick would let the panel describe a repository the
 *   rest of the window is not looking at.
 * - **The list.** It comes from the plugin's own server half, which is the only
 *   part that holds a credential and can reach GitHub.
 * - **A poll.** Reads happen when the panel opens, when the scope or the filter
 *   moves, on Refresh, and after a write. A timer would fire against a view
 *   nobody is looking at, and a run that finishes while the panel is closed is
 *   answered by the next open.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { RepoPicker, usePanelHost, useRepoScope, useRpc, useSessionState } from '@kabmo-labs/kabmo-ui';
import { Alert, Button, EmptySearch, LoadingOverlay, PanelToolbar, Picker, RefreshButton, ResultState } from '@kabmo-labs/kabmo-ui/components';

import {
  RPC,
  type ActInput,
  type ActResult,
  type ListInput,
  type RunDetail,
  type RunFilter,
  type RunPage,
  type RunVerb,
} from '../protocol';
import { RunView } from './RunView';
import { RunRowView } from './Row';
import { age, stateClass, stateMark } from './format';

const NO_FILTER: RunFilter = { branch: '', status: '' };

const STATUSES = [
  { value: '', label: 'All states' },
  { value: 'in_progress', label: 'Running' },
  { value: 'failure', label: 'Failing' },
  { value: 'success', label: 'Passing' },
  { value: 'queued', label: 'Queued' },
] as const;

export function ActionsPanel() {
  const host = usePanelHost();
  const scope = useRepoScope();
  const root = scope.root ?? '';
  const repo = scope.repo || '.';

  const [filter, setFilter] = useSessionState<RunFilter>('actions.filter', NO_FILTER);
  const [selected, setSelected] = useSessionState<number | null>('actions.runId', null);
  const [page, setPage] = useState<RunPage | null>(null);
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [actBusy, setActBusy] = useState(false);
  const [actMessage, setActMessage] = useState<string | null>(null);
  const [actError, setActError] = useState<string | null>(null);
  const [branchDraft, setBranchDraft] = useState(filter.branch);

  const list = useRpc<ListInput, RunPage>(RPC.list);
  const run = useRpc<{ root: string; repo: string; id: number }, RunDetail>(RPC.run);
  const act = useRpc<ActInput, ActResult>(RPC.act);

  // `useRpc` hands back a fresh object per render, so putting `call` in a
  // dependency list re-runs the read on every render — the unbounded loop the
  // forge panel's `use-forge.ts` documents. Refs hold the newest call while the
  // effects key on the facts that actually changed.
  const listCall = useRef(list.call);
  listCall.current = list.call;
  const runCall = useRef(run.call);
  runCall.current = run.call;
  const actCall = useRef(act.call);
  actCall.current = act.call;

  const filterKey = `${filter.branch}\u0000${filter.status}`;

  const readList = (): void => {
    if (!root) return;
    setLoading(true);
    void listCall.current({ root, repo, filter }).then((outcome) => {
      setLoading(false);
      if (outcome.ok) {
        setPage(outcome.value as RunPage);
        setError(null);
      } else {
        // A failed read must not leave the PREVIOUS scope's rows on screen under
        // a moved picker — `.wiki` would draw the parent repo's thirty runs.
        setPage(null);
        setError(outcome.error.message);
      }
    });
  };

  // The scope and the filter are what a page answers; when either moves, the
  // page on hand describes a different question and is dropped before the read.
  useEffect(() => {
    setPage(null);
    setError(null);
  }, [`${root}\u0000${repo}\u0000${filterKey}`]);

  useEffect(() => {
    if (!host.active) return;
    readList();
  }, [root, repo, filterKey, host.active, host.refreshKey]);

  const readDetail = (id: number): void => {
    if (!root) return;
    setDetail(null);
    setDetailError(null);
    void runCall.current({ root, repo, id }).then((outcome) => {
      if (outcome.ok) setDetail(outcome.value as RunDetail);
      else setDetailError(outcome.error.message);
    });
  };

  useEffect(() => {
    if (selected === null) {
      setDetail(null);
      return;
    }
    readDetail(selected);
  }, [selected, root, repo, host.refreshKey]);

  const onAct = (verb: RunVerb): void => {
    if (selected === null) return;
    setActBusy(true);
    setActError(null);
    setActMessage(null);
    void actCall.current({ root, repo, id: selected, verb }).then((outcome) => {
      setActBusy(false);
      if (outcome.ok) {
        setActMessage((outcome.value as ActResult).message);
        readList();
        readDetail(selected);
      } else {
        setActError(outcome.error.message);
      }
    });
  };

  if (!root) {
    return <ResultState title="No workspace" description="Open a workspace folder to read its Actions runs." />;
  }

  if (selected !== null) {
    if (detailError) {
      return (
        <ResultState
          tone="error"
          title="Could not read the run."
          description={detailError}
          action={<Button size="xs" onClick={() => setSelected(null)}>← Runs</Button>}
        />
      );
    }
    if (!detail) return <LoadingOverlay label="Reading the run…" />;
    return (
      <RunView
        detail={detail}
        root={root}
        repo={repo}
        authenticated={page?.authenticated ?? true}
        actBusy={actBusy}
        actError={actError}
        actMessage={actMessage}
        onBack={() => setSelected(null)}
        onAct={onAct}
      />
    );
  }

  return (
    <div class="flex min-h-0 h-full flex-col">
      <PanelToolbar wrap>
        {/* The SHARED picker, not a copy: a repo chosen here moves Files, Search,
            Source Control, Terminal and Forge, and theirs moves this one. */}
        <RepoPicker scope={scope} className="max-w-[50%]" />
        <input
          value={branchDraft}
          placeholder="any branch"
          aria-label="Branch"
          onInput={(event) => setBranchDraft((event.currentTarget as HTMLInputElement).value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') setFilter({ ...filter, branch: branchDraft });
          }}
          onBlur={() => {
            if (branchDraft !== filter.branch) setFilter({ ...filter, branch: branchDraft });
          }}
          class="w-24 rounded border border-ink/15 bg-transparent px-1.5 py-0.5 font-mono text-[10.5px] text-ink placeholder:text-ink/35 focus:border-ink/30 focus:outline-none"
        />
        <Picker
          value={filter.status}
          options={STATUSES}
          placeholder="All states"
          ariaLabel="State"
          searchable={false}
          allowEmpty={false}
          onChange={(value) => setFilter({ ...filter, status: value })}
        />
        <span class="font-mono text-[10px] text-ink/40">
          {page ? `${page.runs.length}${page.total !== null ? `/${page.total}` : ''}` : ''}
        </span>
        <div class="ml-auto">
          <RefreshButton label="Refresh runs" onClick={readList} busy={loading} disabled={loading} />
        </div>
      </PanelToolbar>

      {page?.notes.map((note) => (
        <p key={note} class="border-b border-ink/5 bg-canvas/40 px-3 py-1 text-[10.5px] text-ink/55">
          {note}
        </p>
      ))}
      {error ? <Alert tone="error">{error}</Alert> : null}

      <div class="min-h-0 flex-1 overflow-auto">
        {loading && !page ? (
          <LoadingOverlay label="Reading runs…" />
        ) : page && page.runs.length === 0 && !error ? (
          <EmptySearch
            query={[filter.branch, filter.status].filter(Boolean).join(' ')}
            message="No runs match this filter."
            onClear={() => setFilter(NO_FILTER)}
          />
        ) : (
          page?.runs.map((row) => <RunRowView key={row.id} run={row} onOpen={(runRow) => setSelected(runRow.id)} />)
        )}
      </div>

      <p class="flex items-center gap-1.5 border-t border-ink/10 px-3 py-1 font-mono text-[10px] text-ink/40">
        <span class={page && page.runs[0] ? stateClass(page.runs[0].state) : 'text-ink/40'} aria-hidden="true">
          {page && page.runs[0] ? stateMark(page.runs[0].state) : '–'}
        </span>
        <span class="truncate">
          {page && page.runs[0] ? `latest ${page.runs[0].name} · ${age(page.runs[0].updatedAt)}` : 'no runs read yet'}
        </span>
      </p>
    </div>
  );
}
