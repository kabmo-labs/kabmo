/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The commit modal's mode and selected ref.
 *
 * The server echoes the ref the page was read from; absence means the mode's
 * default (workspace branch for History, all refs for Graph). Selection is
 * therefore page data, not component state: closing the modal drops the page,
 * and reopening starts at the workspace default again.
 */

import { useCallback, useState } from 'preact/hooks';
import type { CommitHistoryPage } from '@kabmo-labs/kabmo-app-contracts/git';
import { HEAD_REF, localBranchRef } from '@/shared/lib/fs/commit-ref';

interface UseCommitViewOptions {
  output: CommitHistoryPage | null;
  workspaceBranch?: string;
  detached?: boolean;
  onExecuteAction?: (actionType: string, file?: string, extra?: Record<string, string>) => void;
}

export function useCommitView({
  output,
  workspaceBranch,
  detached,
  onExecuteAction,
}: UseCommitViewOptions) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const isGraphMode = output?.title.toLowerCase().includes('graph') ?? false;
  const defaultHistoryRef = detached || !workspaceBranch || workspaceBranch === 'HEAD'
    ? HEAD_REF
    : localBranchRef(workspaceBranch);
  const selectedRef = output?.ref ?? (isGraphMode ? '' : defaultHistoryRef);

  const request = useCallback(
    (actionType: 'history' | 'graph', ref?: string) => {
      onExecuteAction?.(actionType, undefined, ref ? { ref } : undefined);
    },
    [onExecuteAction],
  );

  const selectRef = useCallback(
    (ref: string) => request(isGraphMode ? 'graph' : 'history', ref || undefined),
    [isGraphMode, request],
  );

  const toggleMode = useCallback(
    (graph: boolean) => {
      if (graph !== isGraphMode) request(graph ? 'graph' : 'history');
    },
    [isGraphMode, request],
  );

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    request(isGraphMode ? 'graph' : 'history', output?.ref);
    setTimeout(() => setIsRefreshing(false), 600);
  }, [isGraphMode, output?.ref, request]);

  return { isGraphMode, isRefreshing, selectedRef, toggleMode, selectRef, refresh };
}
