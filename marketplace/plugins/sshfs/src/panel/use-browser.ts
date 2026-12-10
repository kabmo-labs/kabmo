/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The remote listing, and the small mutating verbs the browser offers.
 *
 * A listing is a request per path, not a cached tree: SFTP has no watch, so a
 * "tree" would be stale the moment somebody else wrote to the server, and a
 * 2000-entry folder prefetched eagerly costs more than the click it saves.
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import { useRpc } from '@kabmo-labs/kabmo-ui';
import type { FsEntry, ListResult } from '../protocol';
import { sortEntries, type SortDirection, type SortKey } from '../format';

export interface ListingHandle {
  entries: FsEntry[];
  truncated: boolean;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

export function useListing(mount: string | null, path: string, enabled: boolean): ListingHandle {
  const rpc = useRpc<{ mount: string; path: string }, ListResult>('fs_list');
  const [entries, setEntries] = useState<FsEntry[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (mount === null || !enabled) {
      setEntries([]);
      setTruncated(false);
      return;
    }
    setLoading(true);
    const outcome = await rpc.call({ mount, path });
    setLoading(false);
    if (outcome.ok) {
      const value = outcome.value as ListResult;
      setEntries(value.entries);
      setTruncated(value.truncated);
      setError(null);
    } else {
      setError(outcome.error.message);
    }
  }, [mount, path, enabled, rpc.call]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { entries, truncated, loading, error, reload };
}

export interface SortState {
  key: SortKey;
  direction: SortDirection;
}

/** Apply the chosen order to a listing; a new key starts ascending. */
export function ordered(entries: readonly FsEntry[], sort: SortState): FsEntry[] {
  return sortEntries(entries, sort.key, sort.direction);
}

export function toggleSort(sort: SortState, key: SortKey): SortState {
  if (sort.key !== key) return { key, direction: 'asc' };
  return { key, direction: sort.direction === 'asc' ? 'desc' : 'asc' };
}
