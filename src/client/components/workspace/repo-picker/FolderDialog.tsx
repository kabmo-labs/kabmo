/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The workspace-scoped folder picker behind the repo dropdown's "Select custom
 * folder…" row.
 *
 * The dropdown lists the repositories discovery FOUND, so a directory that is
 * not a git repository — a nested source folder, a scratch tree, a docs root —
 * cannot be reached from it even though every panel can browse such a directory
 * perfectly well (the file routes resolve `repo` as any directory under the
 * root). This dialog is the missing choice.
 *
 * Two properties, both load-bearing:
 *
 * - **The walk never leaves the workspace root.** Navigation is built from
 *   child NAMES the server returned for a directory under the root, and there is
 *   no path field: a typed absolute path would be a second, weaker scope check in
 *   the client, while the pick is only meaningful as a root-relative path.
 * - **A slow listing cannot overwrite a newer one.** Navigating two levels in
 *   quick succession returns two responses out of order; applying the first
 *   would draw a sibling's contents under the current breadcrumb.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { ChevronRight, Folder, FolderOpen, Loader2 } from 'lucide-preact';
import { Modal } from '@/client/components/common/Modal';
import { fetchDirectories, type DirectoryEntry } from '@/shared/lib/fs/browse';
import { workspaceFolderName } from '@/shared/lib/fs/repo-label';
import { toAbsolutePath } from '@kabmo-labs/kabmo-fs/media/paths';

interface FolderDialogProps {
  isOpen: boolean;
  /** The workspace root the walk is confined to. */
  rootPath?: string;
  /** The current pick, so the walk starts where the panels are. */
  activeRepo: string;
  /** A root-relative directory; `'.'` is the workspace root itself. */
  onSelect: (repo: string) => void;
  onClose: () => void;
}

/**
 * A stored pick as a directory the walk can enter. An old or hand-edited value
 * can carry separators or `..`; the dialog only ever walks DOWN from the root,
 * so those segments are dropped rather than handed to the listing route.
 */
function directoryOf(repo: string): string {
  if (!repo || repo === '.') return '';
  return repo
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..')
    .join('/');
}

interface FolderWalkProps {
  rootPath?: string;
  /** The scope at the moment the dialog opened. */
  activeRepo: string;
  onSelect: (repo: string) => void;
  onClose: () => void;
}

/**
 * The dialog is only mounted while open, so the walk starts at the pick that is
 * current THEN. A reset effect would instead render one frame at the root and
 * fetch it — a wasted listing and a flash of the wrong folder before the walk
 * moved to the pick.
 */
export function FolderDialog({ isOpen, rootPath, activeRepo, onSelect, onClose }: FolderDialogProps) {
  if (!isOpen) return null;
  return <FolderWalk rootPath={rootPath} activeRepo={activeRepo} onSelect={onSelect} onClose={onClose} />;
}

function FolderWalk({ rootPath, activeRepo, onSelect, onClose }: FolderWalkProps) {
  const [rel, setRel] = useState(() => directoryOf(activeRepo));
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [loading, setLoading] = useState(Boolean(rootPath));
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (!rootPath) return;
    const request = requestRef.current + 1;
    requestRef.current = request;
    setLoading(true);
    setError(null);
    // `includeHidden`: the scope picker must reach a `.wiki`/`.omp` folder that
    // the caller already knows is here. The workspace chooser keeps the filter.
    void fetchDirectories(rel ? toAbsolutePath(rootPath, rel) : rootPath, { includeHidden: true })
      .then((data) => {
        if (requestRef.current !== request) return;
        setEntries(data.directories ?? []);
      })
      .catch((cause: unknown) => {
        if (requestRef.current !== request) return;
        setEntries([]);
        setError(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => {
        if (requestRef.current === request) setLoading(false);
      });
  }, [rootPath, rel]);

  const segments = rel ? rel.split('/') : [];
  const rootName = workspaceFolderName(rootPath);

  return (
    <Modal
      onClose={onClose}
      maxWidthClass="max-w-[min(96vw,520px)]"
      ariaLabel="Select a folder in this workspace"
      header={
        <div className="flex items-center gap-2 min-w-0">
          <FolderOpen size={14} className="text-ink/60 flex-shrink-0" />
          <h2 className="text-sm font-semibold text-ink">Select folder</h2>
          <span className="text-[10px] font-mono text-ink/50 truncate">{rootName}</span>
        </div>
      }
      footer={
        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-ink/10 flex-shrink-0">
          <span className="text-[10px] font-mono text-ink/45 truncate">Only folders inside this workspace</span>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-ink/60 hover:text-ink transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onSelect(rel || '.')}
              disabled={!rootPath || loading || Boolean(error)}
              className="px-3.5 py-1.5 text-xs font-medium bg-ink text-canvas rounded hover:bg-ink/90 disabled:opacity-50 transition-colors cursor-pointer"
            >
              Use this folder
            </button>
          </div>
        </div>
      }
    >
      <div className="px-5 py-2.5 border-b border-ink/10 flex items-center gap-1 min-w-0 text-[11px] text-ink/50">
        <button
          type="button"
          onClick={() => setRel('')}
          className="hover:text-ink transition-colors truncate max-w-[45%]"
        >
          {rootName}
        </button>
        {segments.map((segment, index) => {
          const target = segments.slice(0, index + 1).join('/');
          const isLast = index === segments.length - 1;
          return (
            <span key={target} className="flex items-center gap-1 min-w-0">
              <ChevronRight size={10} className="text-ink/20 flex-shrink-0" />
              {isLast ? (
                <span className="text-ink/70 truncate">{segment}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => setRel(target)}
                  className="hover:text-ink transition-colors truncate"
                >
                  {segment}
                </button>
              )}
            </span>
          );
        })}
      </div>

      <div className="min-h-[40vh] max-h-[60vh] overflow-y-auto scrollbar-overlay-container p-1.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink/50 font-mono">
            <Loader2 size={14} className="animate-spin text-info-text" />
            Reading folders…
          </div>
        ) : error ? (
          <div className="py-12 px-6 text-center text-xs text-error-text font-mono">{error}</div>
        ) : entries.length === 0 ? (
          <div className="py-12 text-center text-xs text-ink/40 font-mono">No subfolders</div>
        ) : (
          entries.map((dir) => (
            <div
              key={dir.path}
              className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded hover:bg-ink/5 transition-colors"
              onDblClick={() => setRel(rel ? `${rel}/${dir.name}` : dir.name)}
            >
              <button
                type="button"
                onClick={() => setRel(rel ? `${rel}/${dir.name}` : dir.name)}
                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                title={`Open ${dir.name}`}
              >
                <Folder size={14} className="text-ink/50 flex-shrink-0" />
                <span className="text-xs truncate text-ink/85">{dir.name}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelect(rel ? `${rel}/${dir.name}` : dir.name)}
                className="touch-shown-flex hidden group-hover:flex px-2 py-0.5 rounded bg-ink text-canvas text-[10px] font-semibold hover:bg-ink/80 transition-colors flex-shrink-0 cursor-pointer"
              >
                Select
              </button>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
