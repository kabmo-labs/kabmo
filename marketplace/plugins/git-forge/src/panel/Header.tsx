/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The panel's header: one toolbar under the host's title row.
 *
 * The host draws the name (`chrome: 'host'`), so this file owns only the
 * controls. They share ONE 40px row, wrapping as the column narrows: the shared
 * repo picker, the provider chip and the link out, then the state segment,
 * "assigned to me", the search field and the label disclosure, with refresh and
 * credential on the trailing edge. A second stacked toolbar is what made this
 * panel's chrome taller than every built-in view beside it.
 *
 * **Search is a field, not a hidden mode.** Finding an issue by its text is the
 * most common thing a reader does here, and it used to sit behind a funnel icon
 * that also held the label filter. The two are separate now: the search field is
 * always visible, and the label filter is the one that folds away.
 *
 * **Releases carry no filter row.** No host filters a release collection by
 * state, assignee, label or text, so drawing those controls over it would be a
 * row of switches that change nothing. The row is replaced by the one fact that
 * is true: releases are listed newest first.
 *
 * The provider chip is not decoration: a self-hosted host is routinely GitLab
 * while the reader assumes GitHub, and the vocabulary in the sidebar (MRs vs
 * PRs) is derived from the same fact.
 *
 * The TITLE row belongs to the host (`chrome: 'host'`); this toolbar stays here
 * because it holds controls, not a name.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { RepoPicker, type RepoScopeHandle } from '@kabmo-labs/kabmo-ui';
import { Button, HeaderButton, IconButton, PanelToolbar, RefreshButton, Segmented } from '@kabmo-labs/kabmo-ui/components';

import {
  DEFAULT_FILTER,
  filterIsDefault,
  type ForgeCredential,
  type ForgeFilter,
  type ForgeList,
  type ForgeProvider,
  type ForgeSection,
  type ForgeState,
} from '../protocol';
import { CredentialSheet } from './Credential';
import { Glyph, ICON } from './Glyph';
import { providerLabel } from './format';
import type { Scope } from './use-forge';

interface HeaderProps {
  scope: RepoScopeHandle;
  section: ForgeSection;
  list: ForgeList | null;
  provider: ForgeProvider;
  filter: ForgeFilter;
  loading: boolean;
  credential: ForgeCredential | null;
  /** The same scope the reads use, so the sheet's probe asks about this repo. */
  target: Scope | null;
  onFilter: (next: ForgeFilter) => void;
  onRefresh: () => void;
}

/**
 * How long a typed filter waits before it is read.
 *
 * A filter is applied by the HOST, so every keystroke would otherwise be one
 * request — and on GitHub's search endpoint, one request against a 30/minute
 * budget. The pause is the reader's own: nobody types a label and expects the
 * list to move mid-word.
 */
const TYPE_DELAY_MS = 400;

const STATES: Array<{ value: ForgeState; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
  { value: 'all', label: 'All' },
];

/** The focus ring every control in this header shares. */
const CONTROL = 'tap-target cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20';

export function Header({
  scope,
  section,
  list,
  provider,
  filter,
  loading,
  credential,
  target,
  onFilter,
  onRefresh,
}: HeaderProps) {
  const [expanded, setExpanded] = useState(false);
  const [credentialOpen, setCredentialOpen] = useState(false);
  const narrowed = !filterIsDefault(filter);
  const filterable = section !== 'releases';
  // Bitbucket's list endpoints take no assignee filter, so a "Mine" toggle there
  // would be a control that changes nothing. The server ignores the field; the
  // panel must not offer it.
  const canMine = provider !== 'bitbucket';

  // The two typed fields keep their own draft, committed after a pause. A
  // controlled input bound straight to the committed filter would move the
  // caret on every re-render the read causes.
  const [label, setLabel] = useState(filter.label);
  const [query, setQuery] = useState(filter.query);
  const onFilterRef = useRef(onFilter);
  onFilterRef.current = onFilter;
  const latest = useRef({ label, query });
  latest.current = { label, query };

  // Follow a filter changed from elsewhere (a repo switch resets it, a Clear
  // empties it) — but not the reader's own typing, which is already the draft.
  useEffect(() => {
    setLabel(filter.label);
    setQuery(filter.query);
  }, [filter.label, filter.query]);

  useEffect(() => {
    if (label === filter.label && query === filter.query) return;
    const timer = setTimeout(() => {
      onFilterRef.current({ ...filter, label: latest.current.label, query: latest.current.query });
    }, TYPE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [label, query, filter.state, filter.mine]);

  const refresh = (
    <RefreshButton label="Re-read from the host" onClick={onRefresh} disabled={loading} busy={loading} />
  );

  const credentialButton = (
    <HeaderButton
      label="Credential details"
      pressed={credentialOpen}
      ariaExpanded={credentialOpen}
      onClick={() => setCredentialOpen((value) => !value)}
      title={
        credential?.present
          ? `Credential: ${credential.source}. Open for details.`
          : 'No credential: public repositories only. Open for details.'
      }
    >
      <span className={credential?.present ? 'text-success-text' : 'text-warning-text'}>
        <Glyph path={ICON.key} size={14} />
      </span>
    </HeaderButton>
  );

  return (
    <div className="flex flex-shrink-0 flex-col">
      <PanelToolbar wrap>
        <RepoPicker scope={scope} className="min-w-0" />
        {list && (
          <span
            className="flex-shrink-0 rounded border border-ink/15 bg-ink/5 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-ink/60"
            title={`${list.host}/${list.slug}`}
          >
            {providerLabel(provider)}
          </span>
        )}
        {list && (
          <a
            href={list.webUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open the repository on its host"
            aria-label="Open the repository on its host"
            className={`flex-shrink-0 cursor-pointer rounded-md p-1.5 text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink ${CONTROL}`}
          >
            <Glyph path={ICON.external} size={14} />
          </a>
        )}

        {filterable ? (
          <>
            <Segmented
              value={filter.state}
              options={STATES}
              ariaLabel="State filter"
              onChange={(state) => onFilter({ ...filter, state: state as typeof filter.state })}
            />

            {canMine && (
              <button
                type="button"
                onClick={() => onFilter({ ...filter, mine: !filter.mine })}
                aria-pressed={filter.mine}
                title="Only items assigned to me"
                className={`flex-shrink-0 cursor-pointer rounded-md border px-2 py-1 text-[11px] transition-colors ${CONTROL} ${
                  filter.mine ? 'border-ink/30 bg-ink/10 font-medium text-ink' : 'border-ink/15 text-ink/60 hover:text-ink'
                }`}
              >
                Mine
              </button>
            )}

            <div className="flex min-w-[140px] flex-1 items-center gap-1 rounded-md border border-ink/15 bg-canvas px-2 py-1 focus-within:border-ink/40">
              <span className="flex-shrink-0 text-ink/40">
                <Glyph path={ICON.search} size={11} />
              </span>
              <input
                type="text"
                value={query}
                onInput={(event) => setQuery(event.currentTarget.value)}
                placeholder="Search"
                aria-label="Search titles and bodies"
                className="min-w-0 flex-1 bg-transparent text-[11px] text-ink outline-none placeholder-ink/40"
              />
              {query && (
                <IconButton
                  ariaLabel="Clear the search"
                  onClick={() => setQuery('')}
                  title="Clear the search"
                  size="xs"
                  className={CONTROL}
                >
                  <Glyph path={ICON.cross} size={10} />
                </IconButton>
              )}
            </div>

            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              aria-expanded={expanded}
              title="Label filter"
              aria-label="Label filter"
              className={`flex flex-shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] transition-colors ${CONTROL} ${
                narrowed ? 'text-ink' : 'text-ink/60 hover:text-ink'
              }`}
            >
              <Glyph path={ICON.filter} size={11} />
              {narrowed && <span className="font-medium">filtered</span>}
            </button>
          </>
        ) : (
          <span className="text-[10px] text-ink/55">Newest first. Releases are not filtered.</span>
        )}

        <div className="ml-auto flex items-center gap-0.5">
          {refresh}
          {credentialButton}
        </div>
      </PanelToolbar>

      {expanded && filterable && (
        <div className="flex flex-col gap-1 px-2 pb-1.5">
          <input
            type="text"
            value={label}
            onInput={(event) => setLabel(event.currentTarget.value)}
            placeholder="Label, exactly"
            aria-label="Label filter"
            className="w-full rounded border border-ink/15 bg-canvas px-1.5 py-1 text-[11px] text-ink outline-none placeholder-ink/40 focus:border-ink/40"
          />
          {narrowed && (
            <Button
              size="xs"
              onClick={() => {
                setLabel('');
                setQuery('');
                onFilter(DEFAULT_FILTER);
              }}
              className={`self-start underline underline-offset-2 ${CONTROL}`}
            >
              Clear every filter
            </Button>
          )}
        </div>
      )}

      {credentialOpen && (
        <div className="px-2 pb-1.5">
          <CredentialSheet scope={target} credential={credential} onClose={() => setCredentialOpen(false)} />
        </div>
      )}
    </div>
  );
}
