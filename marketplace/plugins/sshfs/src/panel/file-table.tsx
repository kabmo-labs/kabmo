/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The listing table: sortable, filterable, and expandable IN PLACE.
 *
 * The chevron is a button, so a click on it never navigates: `TableRow` skips a
 * click whose target is a nested control. Expansion loads one directory at a
 * time (SFTP has no watch, and a prefetched tree would be stale before it
 * painted), and the loaded children are kept until the listing is reloaded.
 */

import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import {
  ActionMenu,
  ContextMenu,
  InlineError,
  Spinner,
  Table,
  TableCell,
  TableRow,
  type MenuItem,
} from '@kabmo-labs/kabmo-ui/components';
import { formatBytes, formatMtime, matchesFilter, sortEntries, type SortKey } from '../format';
import type { FsEntry } from '../protocol';
import { childOf } from '../paths';
import type { SortState } from './use-browser';

export interface FileTableProps {
  ariaLabel: string;
  rootPath: string;
  entries: readonly FsEntry[];
  sort: SortState;
  filter: string;
  loading: boolean;
  truncated: boolean;
  emptyLabel: string;
  emptyMenu: readonly MenuItem[];
  menuFor: (entry: FsEntry) => readonly MenuItem[];
  onSort: (key: SortKey) => void;
  onOpen: (entry: FsEntry, target: string) => void;
  loadChildren: (path: string) => Promise<FsEntry[]>;
}

function SortLabel(props: { label: string; column: SortKey; sort: SortState; onSort: (key: SortKey) => void }) {
  const active = props.sort.key === props.column;
  return (
    <button type="button" class="uppercase tracking-wide" onClick={() => props.onSort(props.column)}>
      {props.label} {active ? (props.sort.direction === 'asc' ? '↑' : '↓') : ''}
    </button>
  );
}

export function FileTable(props: FileTableProps) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const [children, setChildren] = useState<Record<string, FsEntry[]>>({});
  const [loadingPath, setLoadingPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (path: string) => {
    if (expanded.includes(path)) {
      setExpanded((current) => current.filter((entry) => entry !== path));
      return;
    }
    setExpanded((current) => [...current, path]);
    if (children[path] !== undefined) return;
    setLoadingPath(path);
    setError(null);
    try {
      const entries = await props.loadChildren(path);
      setChildren((current) => ({ ...current, [path]: entries }));
    } catch (cause) {
      setExpanded((current) => current.filter((entry) => entry !== path));
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoadingPath(null);
    }
  };

  const rows = (directory: string, entries: readonly FsEntry[], depth: number) => {
    const ordered = sortEntries(entries, props.sort.key, props.sort.direction).filter((entry) =>
      matchesFilter(entry.name, props.filter),
    );
    return ordered.map((entry) => {
      const target = childOf(directory, entry.name);
      const open = expanded.includes(target);
      return (
        <Fragment key={target}>
          <TableRow onClick={() => props.onOpen(entry, target)}>
            <TableCell>
              <span class="flex items-center gap-1.5" style={{ paddingLeft: `${depth * 14}px` }}>
                {entry.kind === 'dir' ? (
                  <button
                    type="button"
                    class="w-3 flex-none text-center font-mono text-[10px] text-ink/45 hover:text-ink"
                    aria-label={open ? `Collapse ${entry.name}` : `Expand ${entry.name}`}
                    aria-expanded={open}
                    onClick={(event) => {
                      event.stopPropagation();
                      void toggle(target);
                    }}
                  >
                    {loadingPath === target ? '…' : open ? '▾' : '▸'}
                  </button>
                ) : (
                  <span class="w-3 flex-none text-center font-mono text-[10px] text-ink/35">
                    {entry.kind === 'link' ? '↗' : '·'}
                  </span>
                )}
                <span class="truncate font-mono text-xs">{entry.name}</span>
              </span>
            </TableCell>
            <TableCell align="right">
              <span class="font-mono text-[10px] text-ink/50">
                {entry.kind === 'dir' ? '' : formatBytes(entry.size)}
              </span>
            </TableCell>
            <TableCell>
              <span class="font-mono text-[10px] text-ink/50">{formatMtime(entry.mtimeMs)}</span>
            </TableCell>
            <TableCell>
              <ActionMenu items={[...props.menuFor(entry)]} label={`${entry.name} actions`} />
            </TableCell>
          </TableRow>
          {entry.kind === 'dir' && open ? rows(target, children[target] ?? [], depth + 1) : null}
        </Fragment>
      );
    });
  };

  if (props.loading && props.entries.length === 0) {
    return (
      <div class="flex flex-1 items-center justify-center gap-2 text-xs text-ink/50">
        <Spinner /> Reading folder…
      </div>
    );
  }

  const visibleRoot = sortEntries(props.entries, props.sort.key, props.sort.direction).filter((entry) =>
    matchesFilter(entry.name, props.filter),
  );

  return (
    <ContextMenu items={[...props.emptyMenu]} label="Folder actions">
      <div class="min-h-0 flex-1 overflow-auto">
        {error ? (
          <div class="p-2">
            <InlineError>{error}</InlineError>
          </div>
        ) : null}
        <Table ariaLabel={props.ariaLabel}>
          <thead>
            <tr>
              <TableCell header>
                <SortLabel label="Name" column="name" sort={props.sort} onSort={props.onSort} />
              </TableCell>
              <TableCell header align="right" width="88px">
                <SortLabel label="Size" column="size" sort={props.sort} onSort={props.onSort} />
              </TableCell>
              <TableCell header width="132px">
                <SortLabel label="Modified" column="mtime" sort={props.sort} onSort={props.onSort} />
              </TableCell>
              <TableCell header width="36px">
                {''}
              </TableCell>
            </tr>
          </thead>
          <tbody>{rows(props.rootPath, props.entries, 0)}</tbody>
        </Table>
        {visibleRoot.length === 0 ? (
          <div class="p-4 text-center text-[11px] text-ink/45">{props.emptyLabel}</div>
        ) : null}
        {props.truncated ? (
          <div class="p-2 text-center text-[10px] text-ink/45">The listing stopped at 2000 entries.</div>
        ) : null}
      </div>
    </ContextMenu>
  );
}
