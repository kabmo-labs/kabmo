/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Everything a file-tree row does that is not rendering: the context menu's
 * action dispatch, the rename/delete/history dialogs and their server calls.
 *
 * Extracted from the row component because it is a stateful cluster with one
 * shared dependency (`/api/fs/action` and the fetcher that submits to it), and
 * because the row is at the repository's line ceiling. The component keeps the
 * markup and the handlers that need its own DOM node; this keeps the behavior.
 *
 * The row's "New File" is NOT implemented here: it delegates to `useFileCreate`,
 * the same flow the panel's own background menu uses, so the two cannot drift on
 * what a refusal and a success do.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import type { FormEvent, RefObject } from 'preact/compat';
import { useFetcher } from '@/client/lib/router/fetcher';
import { toAbsolutePath } from '@kabmo-labs/kabmo-fs/media/paths';
import { copyToClipboard } from '@/client/hooks/ui/clipboard';
import { useFileCreate, type CreatedEntry } from '@/client/hooks/workspace/file-create';
import type { FileClipboard, ClipboardTarget } from '@/client/hooks/workspace/file-clipboard';
import type { FileArchive } from '@/client/hooks/workspace/file-archive';
import { clipboardLabel } from '@/shared/lib/fs/clipboard';
import { isArchiveName } from '@/shared/lib/fs/archive';
import type { FsActionResponse } from '@/shared/types';

export interface FileActionTarget {
  path: string;
  name: string;
  /** Absolute base dir of the listing, anchoring Copy Path. */
  basePath?: string;
  rootPath?: string;
  repo?: string;
}

export interface FileActionDeps {
  file: FileActionTarget;
  /** Which diff to open, when the row is a changed file. */
  diff?: { staged?: boolean; status?: string };
  onOpenFile?: (file: { path: string; name: string; root?: string; repo?: string }) => void;
  /** Re-read the tree — a DELETE has no local answer, so it re-reads. */
  onActionComplete: () => void;
  /**
   * A row the panel just created, placed locally.
   *
   * A create answers with the whole result, so the tree inserts it rather than
   * re-reading the root plus every open folder to learn it back.
   */
  onCreated?: (entry: CreatedEntry) => void;
  /** A row the panel just renamed, moved locally — same reason as `onCreated`. */
  onRenamed?: (fromPath: string, toPath: string) => void;
  /**
   * Split this row's collapsed chain into one row per directory.
   *
   * Present only where an unfold makes sense (a folder whose label names more
   * than one directory); the menu row that calls it is drawn from the same
   * condition, so a menu never offers an action the panel cannot perform.
   */
  onUnfold?: () => void;
  /** Fold this row back into the one chain row it is listed as. */
  onFold?: () => void;
  /** The panel's clipboard: Cut/Copy fill it, Paste reads it. */
  clipboard: FileClipboard;
  /** Whether this row is a folder — what Cut/Copy/Paste need to name their target. */
  isFolder: boolean;
  /**
   * The rows the panel has MARKED. When this row is one of several, every batch
   * verb acts on the whole selection; the row that was right-clicked only
   * supplies the menu.
   */
  selection: readonly ClipboardTarget[];
  /** True when this row is part of the marked set. */
  selected: boolean;
  /** The panel's archive dialogs. */
  archive: FileArchive;
}

export interface FileActions {
  contextMenu: { x: number; y: number } | null;
  contextMenuRef: RefObject<HTMLDivElement | null>;
  openContextMenu: (x: number, y: number) => void;
  closeContextMenu: () => void;
  showRenameModal: boolean;
  showDeleteModal: boolean;
  showHistoryModal: boolean;
  showCreateModal: boolean;
  /** Whether the open create dialog makes a folder. */
  createKind: 'file' | 'folder';
  /** The server's refusal for the create request, rendered inside its dialog. */
  createError: string | null;
  createName: string;
  setCreateName: (value: string) => void;
  renameValue: string;
  setRenameValue: (value: string) => void;
  /** The server's refusal for the rename request, rendered inside its dialog. */
  renameError: string | null;
  /** True while a request is in flight; every dialog's buttons read it. */
  busy: boolean;
  /** Label of the row's Paste action, or null when a paste cannot land here. */
  pasteLabel: string | null;
  /** How many rows the batch verbs act on — one, or the panel's selection. */
  selectionCount: number;
  /** True when the row itself is an archive the Extract flow understands. */
  isArchive: boolean;
  /**
   * True when the row's label names more than one directory — a collapsed
   * chain, whose inner levels are not rows and therefore not renameable until
   * it is unfolded.
   */
  chainLabel: boolean;
  /** True when this row is an unfolded chain's outermost level, so it can fold. */
  foldable: boolean;
  /** The fetcher's own state/data, for the history modal. */
  fetcherState: string;
  fetcherData: FsActionResponse | undefined;
  handleAction: (actionType: string) => void;
  submitCreate: (e: FormEvent) => void;
  submitRename: (e: FormEvent) => void;
  submitDelete: () => void;
  closeCreate: () => void;
  closeDelete: () => void;
  closeRename: () => void;
  closeHistory: () => void;
}

export function useFileActions({ file, diff, onOpenFile, onActionComplete, onCreated, onRenamed, onUnfold, onFold, clipboard, isFolder, selection, selected, archive }: FileActionDeps): FileActions {
  const actionFetcher = useFetcher<FsActionResponse>();
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [renameValue, setRenameValue] = useState(file.path);
  const [renameError, setRenameError] = useState<string | null>(null);

  const repo = file.repo;
  const rootPath = file.rootPath;

  // The row's own "New File": the SAME flow the panel's root menu uses, so a
  // refusal keeps the dialog open with the server's reason and a success opens
  // the file — two copies of that rule would drift.
  const create = useFileCreate({
    folderPath: file.path,
    rootPath,
    repo,
    // The tree places the entry itself and does NOT reload: the response names
    // the whole result, and re-reading the root plus every open folder to learn
    // it back is the reload this path exists to avoid.
    onCreated: (entry) => (onCreated ? onCreated(entry) : onActionComplete()),
    onOpenCreated: (created) => onOpenFile?.({ ...created, root: rootPath, repo: repo || '.' }),
  });

  /**
   * The payload already acted on.
   *
   * The fetcher keeps `data` until the next request, and the callbacks below
   * (`onActionComplete` → the panel's refresh → a re-render with a fresh
   * callback identity) would otherwise re-run this effect for the SAME
   * response forever: an unguarded effect here is an infinite refresh loop that
   * pins the tab the moment a file is created.
   */
  const handledRef = useRef<FsActionResponse | null>(null);

  useEffect(() => {
    if (actionFetcher.state !== 'idle' || !actionFetcher.data) return;
    const data = actionFetcher.data;
    if (handledRef.current === data) return;
    handledRef.current = data;
    // A create never reaches here: it rides its own fetcher (see
    // `useFileCreate`), so this one only ever answers a rename, a delete or a
    // history read.
    if (data.success && !data.type) {
      setShowRenameModal(false);
      setShowDeleteModal(false);
      setRenameError(null);
      // A rename response names both ends, so the tree moves the row locally
      // instead of re-reading every open folder to discover the move.
      if (data.previousPath && data.path && onRenamed) onRenamed(data.previousPath, data.path);
      else onActionComplete();
    } else if (!data.success && data.error && showRenameModal) {
      // A refusal keeps the dialog open with the server's own words beside the
      // field: "already exists" is a message about what to type next.
      setRenameError(data.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionFetcher.state, actionFetcher.data]);

  const submitAction = (formData: FormData) => {
    if (repo && repo !== '.') formData.append('repo', repo);
    if (rootPath) formData.append('root', rootPath);
    void actionFetcher.submit(formData, { method: 'post', action: '/api/fs/action' });
  };

  const openFile = () => {
    onOpenFile?.({ path: file.path, name: file.name, root: rootPath, repo: repo || '.' });
  };

  const clipboardTarget: ClipboardTarget = { path: file.path, name: file.name, kind: isFolder ? 'folder' : 'file' };
  // The menu's verbs act on the marked rows when this row is one of them; a
  // right-click on an unmarked row never gets here — the panel selects it first.
  const targets = selected && selection.length > 1 ? selection : [clipboardTarget];
  const archiveTarget = isArchiveName(file.name);
  /**
   * The row's Paste label, or null when a paste cannot land here.
   *
   * A refusal is not a disabled row: a folder inside the copied folder's own
   * subtree, or an entry from another workspace, has no destination — and a row
   * that is always present and always refuses reads as broken. The reason
   * itself is reported when the paste is attempted through the panel's own
   * background menu, which cannot know which rows are illegal.
   */
  const pasteLabel = clipboard.clip && !clipboard.refusalFor(clipboardTarget)
    ? `Paste ${clipboardLabel(clipboard.clip) ?? 'item'}`
    : null;

  const handleAction = (actionType: string) => {
    setContextMenu(null);
    setRenameError(null);
    if (actionType === 'view') {
      openFile();
    } else if (actionType === 'diff') {
      window.dispatchEvent(new CustomEvent('omp:open-diff', {
        detail: {
          file: file.path,
          staged: diff?.staged,
          status: diff?.status || 'M',
          repo: repo || '.',
          root: rootPath,
        },
      }));
    } else if (actionType === 'explorer') {
      const fd = new FormData();
      fd.append('actionType', 'open_explorer');
      fd.append('path', file.path);
      submitAction(fd);
    } else if (actionType === 'copy_path') {
      void copyToClipboard(toAbsolutePath(file.basePath, file.path));
    } else if (actionType === 'copy_relative') {
      void copyToClipboard(file.path);
    } else if (actionType === 'history') {
      setShowHistoryModal(true);
      const fd = new FormData();
      fd.append('actionType', 'git_history');
      fd.append('path', file.path);
      submitAction(fd);
    } else if (actionType === 'rename') {
      setRenameValue(file.path);
      setShowRenameModal(true);
    } else if (actionType === 'unfold') {
      onUnfold?.();
    } else if (actionType === 'fold') {
      onFold?.();
    } else if (actionType === 'new_file') {
      create.openDialog('file');
    } else if (actionType === 'new_folder') {
      create.openDialog('folder');
    } else if (actionType === 'delete') {
      setShowDeleteModal(true);
    } else if (actionType === 'cut') {
      clipboard.cut(targets);
    } else if (actionType === 'copy') {
      clipboard.copy(targets);
    } else if (actionType === 'compress') {
      archive.openCompress(targets);
    } else if (actionType === 'extract') {
      archive.openExtract(clipboardTarget);
    } else if (actionType === 'duplicate') {
      clipboard.duplicate(clipboardTarget);
    } else if (actionType === 'paste') {
      clipboard.paste(clipboardTarget);
    }
  };

  const submitRename = (e: FormEvent) => {
    e.preventDefault();
    setRenameError(null);
    const fd = new FormData();
    fd.append('actionType', 'rename');
    fd.append('path', file.path);
    fd.append('newPath', renameValue);
    submitAction(fd);
  };

  const submitDelete = () => {
    const fd = new FormData();
    fd.append('actionType', 'delete');
    if (targets.length > 1) fd.append('paths', JSON.stringify(targets.map((target) => target.path)));
    else fd.append('path', file.path);
    submitAction(fd);
  };

  return {
    contextMenu,
    contextMenuRef,
    openContextMenu: (x, y) => setContextMenu({ x, y }),
    closeContextMenu: () => setContextMenu(null),
    showRenameModal,
    showDeleteModal,
    showHistoryModal,
    showCreateModal: create.open,
    createKind: create.kind,
    createError: create.error,
    createName: create.name,
    setCreateName: create.setName,
    renameValue,
    setRenameValue,
    renameError,
    busy: actionFetcher.state !== 'idle' || create.busy || clipboard.busy || archive.busy,
    pasteLabel,
    selectionCount: targets.length,
    isArchive: archiveTarget,
    chainLabel: onUnfold !== undefined,
    foldable: onFold !== undefined,
    fetcherState: actionFetcher.state,
    fetcherData: actionFetcher.data,
    handleAction,
    submitCreate: create.submit,
    submitRename,
    submitDelete,
    closeCreate: create.closeDialog,
    closeDelete: () => setShowDeleteModal(false),
    closeRename: () => setShowRenameModal(false),
    closeHistory: () => setShowHistoryModal(false),
  };
}
