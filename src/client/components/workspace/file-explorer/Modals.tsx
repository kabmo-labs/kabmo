import { createPortal } from 'preact/compat';
import type { FormEvent } from 'preact/compat';
import { History, RefreshCw, X } from 'lucide-preact';
import type { FsActionResponse } from '@/shared/types';

interface NewFileModalProps {
  /** Folder the entry will be created in, relative to the listed root. */
  folderPath: string;
  /** What the dialog creates — a file or a folder. */
  kind: 'file' | 'folder';
  value: string;
  /** Server's refusal (a name that already exists, a bad path), shown inline. */
  error?: string | null;
  isLoading: boolean;
  onChange: (value: string) => void;
  onCancel: () => void;
  onSubmit: (e: FormEvent) => void;
}

/**
 * The "New File" / "New Folder" dialog.
 *
 * The folder is the one that was right-clicked, shown as a fixed prefix so the
 * field's meaning is unambiguous — and the name may carry SEGMENTS
 * (`lib/parse.ts`, `src/nested/x.ts`), which creates every directory on the way
 * in one step. The grammar that keeps that inside the named folder is the
 * server's, so the field does not restate it; it only says what it accepts.
 *
 * The input starts empty (no `.txt` default): a name is what the user has in
 * mind, and a prefilled suffix is a character to delete before every keystroke
 * lands. The server's refusal is rendered INLINE rather than as a toast: the
 * field is still open, and "already exists" is a message about what to type
 * next, not a notification about something that happened.
 */
export function FileCreateModal({ folderPath, kind, value, error, isLoading, onChange, onCancel, onSubmit }: NewFileModalProps) {
  const label = kind === 'folder' ? 'Folder' : 'File';
  return createPortal(
    <div className="fixed inset-0 modal-scrim z-[100] flex items-center justify-center modal-safe backdrop-blur-sm">
      <form onSubmit={onSubmit} className="glass-overlay bg-paper rounded shadow-xl p-4 w-full max-w-sm border border-ink/10 font-sans">
        <h3 className="font-semibold text-ink mb-3 text-sm">New {label}</h3>
        <div className="flex items-center gap-1 mb-1 text-xs font-mono text-ink/50 min-w-0">
          <span className="truncate" title={folderPath}>{folderPath || '.'}/</span>
        </div>
        <input
          autoFocus
          type="text"
          value={value}
          onChange={e => onChange(e.currentTarget.value)}
          placeholder={kind === 'folder' ? 'folder name or nested/path' : 'file name or nested/path'}
          aria-label={`New ${label.toLowerCase()} name`}
          className={`w-full bg-paper border rounded px-2 py-1.5 text-xs font-mono focus:outline-none mb-1 ${
            error ? 'border-error' : 'border-ink/20 focus:border-ink'
          }`}
        />
        <p className="text-[10px] text-ink/40 mb-2">
          Nested paths create the folders they need — <span className="font-mono">lib/parse.ts</span>.
        </p>
        {error && <p className="text-[11px] text-error-text mb-2">{error}</p>}
        <div className="flex justify-end space-x-2 mt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-xs text-ink hover:bg-ink/5 rounded transition-colors"
            disabled={isLoading}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3 py-1.5 text-xs bg-ink text-canvas rounded hover:bg-ink/90 transition-colors flex items-center"
            disabled={isLoading || !value.trim()}
          >
            {isLoading ? 'Creating...' : 'Create'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}

interface DeleteModalProps {
  /** The entry's real path — what is deleted, and what the dialog must name. */
  fileName: string;
  /** The row's label, when it differs from the path (a collapsed chain). */
  displayName?: string;
  isFolder: boolean;
  /** How many entries the confirmation removes; 1 for the row's own dialog. */
  count?: number;
  isLoading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function FileDeleteModal({ fileName, displayName, isFolder, count = 1, isLoading, onCancel, onConfirm }: DeleteModalProps) {
  const multiple = count > 1;
  return createPortal(
    <div className="fixed inset-0 modal-scrim z-[100] flex items-center justify-center modal-safe backdrop-blur-sm">
      <div className="glass-overlay bg-paper rounded shadow-xl p-4 w-full max-w-sm border border-ink/10 font-sans">
        <h3 className="font-semibold text-ink mb-2 text-sm">Delete {multiple ? `${count} Items` : isFolder ? 'Folder' : 'File'}</h3>
        <p className="text-xs text-ink/70 mb-4">
          Are you sure you want to delete {multiple ? <>the {count} selected entries</> : <span className="font-mono bg-canvas px-1 rounded">{fileName}</span>}? This action cannot be undone.
        </p>
        {/* A collapsed chain row is LABELLED `com/java/app/package` but its path
            is the deepest directory, and that is what gets deleted. Naming only
            the label would promise a removal of four directories and perform
            one, so the dialog says which it is. */}
        {displayName && displayName !== fileName && (
          <p className="text-[11px] text-ink/50 mb-4">
            The row is <span className="font-mono">{displayName}</span>; this deletes{' '}
            <span className="font-mono">{fileName}</span> only.
          </p>
        )}
        <div className="flex justify-end space-x-2">
          <button 
            onClick={onCancel}
            className="px-3 py-1.5 text-xs text-ink hover:bg-ink/5 rounded transition-colors"
            disabled={isLoading}
          >
            Cancel
          </button>
          <button 
            onClick={onConfirm}
            className="px-3 py-1.5 text-xs bg-error text-white rounded hover:bg-error/90 transition-colors flex items-center"
            disabled={isLoading}
          >
            {isLoading ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface RenameModalProps {
  isFolder: boolean;
  renameValue: string;
  originalPath: string;
  /** The row's label, when it differs from the path (a collapsed chain). */
  displayName?: string;
  /** The server's refusal (an existing destination, a bad path), shown inline. */
  error?: string | null;
  isLoading: boolean;
  onChange: (value: string) => void;
  onCancel: () => void;
  onSubmit: (e: FormEvent) => void;
}

/**
 * Rename, with the WHOLE path in the field.
 *
 * The field holds the path relative to the listed root, not just the leaf name,
 * because that is what makes a nested destination reachable: `src/a.ts` →
 * `lib/deep/a.ts` both renames the file and moves it, and its parents are
 * created on the way. A leaf-only field would have made that a create-then-
 * delete, which is not a rename.
 *
 * A collapsed chain row is LABELLED `dev/src/main/code` while its path is the
 * deepest directory only, so the field shows the path and the dialog says which
 * of the two it renames — typing the label would otherwise move the deepest
 * directory out and leave the rest of the chain behind.
 */
export function FileRenameModal({ isFolder, renameValue, originalPath, displayName, error, isLoading, onChange, onCancel, onSubmit }: RenameModalProps) {
  return createPortal(
    <div className="fixed inset-0 modal-scrim z-[100] flex items-center justify-center modal-safe backdrop-blur-sm">
      <form onSubmit={onSubmit} className="glass-overlay bg-paper rounded shadow-xl p-4 w-full max-w-sm border border-ink/10 font-sans">
        <h3 className="font-semibold text-ink mb-3 text-sm">Rename {isFolder ? 'Folder' : 'File'}</h3>
        <input 
          autoFocus
          type="text" 
          value={renameValue}
          onChange={e => onChange(e.currentTarget.value)}
          aria-label={`Rename ${isFolder ? 'folder' : 'file'} path`}
          className={`w-full bg-paper border rounded px-2 py-1.5 text-xs font-mono focus:outline-none mb-1 ${
            error ? 'border-error' : 'border-ink/20 focus:border-ink'
          }`}
        />
        <p className="text-[10px] text-ink/40 mb-2">
          Paths are relative to the tree — <span className="font-mono">lib/deep/name.ts</span> moves it too.
        </p>
        {displayName && (
          <p className="text-[11px] text-ink/50 mb-2">
            The row is <span className="font-mono">{displayName}</span>; this renames{' '}
            <span className="font-mono">{originalPath}</span>. Use{' '}
            <span className="font-mono">Unfold Folders</span> to rename a folder inside the chain.
          </p>
        )}
        {error && <p className="text-[11px] text-error-text mb-2">{error}</p>}
        <div className="flex justify-end space-x-2">
          <button 
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-xs text-ink hover:bg-ink/5 rounded transition-colors"
            disabled={isLoading}
          >
            Cancel
          </button>
          <button 
            type="submit"
            className="px-3 py-1.5 text-xs bg-ink text-canvas rounded hover:bg-ink/90 transition-colors flex items-center"
            disabled={isLoading || !renameValue.trim() || renameValue === originalPath}
          >
            {isLoading ? 'Renaming...' : 'Rename'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}

interface HistoryModalProps {
  filePath: string;
  fetcherState: string;
  fetcherData: FsActionResponse | undefined;
  onClose: () => void;
}

export function FileHistoryModal({ filePath, fetcherState, fetcherData, onClose }: HistoryModalProps) {
  const rows = fetcherData?.type === 'history' ? fetcherData.data : undefined;
  return createPortal(
    <div className="fixed inset-0 modal-scrim z-[100] flex items-center justify-center modal-safe backdrop-blur-sm">
      <div className="glass-overlay bg-paper rounded-lg shadow-xl w-full max-w-4xl border border-ink/10 flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between p-4 border-b border-ink/10">
          <h3 className="text-sm font-semibold text-ink flex items-center space-x-2">
            <History size={16} className="text-ink/60" />
            <span>Git History: <span className="font-mono font-normal opacity-80">{filePath}</span></span>
          </h3>
          <button 
            onClick={onClose}
            className="p-1 hover:bg-ink/5 rounded text-ink/60 transition-colors"
          >
            <X size={14} />
          </button>
        </div>
        
        <div className="flex-1 scrollbar-overlay-container p-2">
          {fetcherState === 'idle' ? (
            rows ? (
              rows.length > 0 ? (
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-canvas sticky top-0 z-10 border-b border-ink/10">
                    <tr>
                      <th className="px-3 py-2 font-semibold text-ink/70 rounded-tl">Description</th>
                      <th className="px-3 py-2 font-semibold text-ink/70 w-32">Date</th>
                      <th className="px-3 py-2 font-semibold text-ink/70 w-32">Author</th>
                      <th className="px-3 py-2 font-semibold text-ink/70 w-24 text-right rounded-tr">Commit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {rows.map((row, i) => (
                      <tr key={i} className="hover:bg-ink/[0.03] transition-colors group">
                        <td className="px-3 py-2 text-ink">
                          {row.message ? <span className="font-medium text-ink/90 group-hover:text-ink">{row.message}</span> : null}
                        </td>
                        <td className="px-3 py-2 text-ink/60 whitespace-nowrap font-mono text-[10.5px]">
                          {row.time}
                        </td>
                        <td className="px-3 py-2 text-ink/70 whitespace-nowrap truncate max-w-[120px]">
                          {row.author}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {row.hash ? <span className="font-mono text-ink/50 group-hover:text-ink font-semibold transition-colors bg-canvas px-1.5 py-0.5 rounded border border-ink/10">{row.hash}</span> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-8 text-center text-ink/40 font-mono text-xs">No commit history found for this file.</div>
              )
            ) : fetcherData?.error ? (
              <div className="p-8 text-center text-error-text font-mono text-xs">{fetcherData.error}</div>
            ) : (
              <div className="p-8 text-center text-ink/40 font-mono text-xs">Loading history...</div>
            )
          ) : (
            <div className="p-8 text-center text-ink/40 font-mono text-xs flex items-center justify-center space-x-2">
              <RefreshCw size={14} className="animate-spin" />
              <span>Loading history...</span>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
