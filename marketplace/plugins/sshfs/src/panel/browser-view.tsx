/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The remote browser: an address bar, one directory listing (expandable in
 * place), and the verbs on it.
 *
 * The address bar is a TEXT FIELD, Explorer-style: clicking the path turns it
 * into input, Enter jumps, Escape restores. A breadcrumb alone cannot express
 * "go to src/deep/nested" without three clicks, and the server already refuses
 * traversal, so the field is the honest control.
 *
 * A symlink is resolved with `stat` before anything is opened: `lstat` (which
 * the listing uses) reports the link, not its target, and opening a directory
 * link as a text file fails in a way that reads as a broken server.
 */

import { useRef, useState } from 'preact/hooks';
import { useComposer, useRpc } from '@kabmo-labs/kabmo-ui';
import {
  AlertDialog,
  Button,
  InlineError,
  SearchInput,
  type MenuItem,
} from '@kabmo-labs/kabmo-ui/components';
import type { ConfigView, FsEntry, ListResult, StatResult } from '../protocol';
import { childOf, displayPath, parentOf } from '../paths';
import { countLabel, matchesFilter } from '../format';
import { downloadUrl, writeFile } from './api';
import { askAgent } from './composer-prompt';
import { BrowserToolbar } from './browser-toolbar';
import { FileTable } from './file-table';
import { NameDialog } from './name-dialog';
import { UploadStatus } from './upload-status';
import { useUploads } from './use-uploads';
import { ordered, toggleSort, useListing, type SortState } from './use-browser';

export interface BrowserViewProps {
  pluginId: string;
  mount: ConfigView;
  path: string;
  onPath: (path: string) => void;
  onOpenFile: (path: string) => void;
  onOpenTerminal: () => void;
  onEditMount: () => void;
  onConnect: () => void;
  onError: (message: string) => void;
}

interface NamePrompt {
  kind: 'mkdir' | 'file' | 'rename';
  target: string;
}

export function BrowserView(props: BrowserViewProps) {
  const { mount, path } = props;
  const listing = useListing(mount.name, path, mount.connected);
  const mkdirRpc = useRpc<{ mount: string; path: string }, { created: boolean }>('fs_mkdir');
  const renameRpc = useRpc<{ mount: string; from: string; to: string }, { renamed: boolean }>('fs_rename');
  const deleteRpc = useRpc<{ mount: string; path: string }, { removed: boolean }>('fs_delete');
  const statRpc = useRpc<{ mount: string; path: string }, StatResult>('fs_stat');
  const listRpc = useRpc<{ mount: string; path: string }, ListResult>('fs_list');
  const composer = useComposer();
  const uploads = useUploads(props.pluginId, mount.name, path, () => void listing.reload());

  const [sort, setSort] = useState<SortState>({ key: 'name', direction: 'asc' });
  const [filter, setFilter] = useState('');
  const [prompt, setPrompt] = useState<NamePrompt | null>(null);
  const [promptError, setPromptError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [doomed, setDoomed] = useState<string | null>(null);
  const [pendingDownload, setPendingDownload] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const navigate = (target: string) => {
    setFilter('');
    props.onPath(target);
  };

  const triggerDownload = (target: string) => {
    const anchor = document.createElement('a');
    anchor.href = downloadUrl(props.pluginId, mount.name, target);
    anchor.download = '';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      props.onError(error instanceof Error ? error.message : 'clipboard is unavailable');
    }
  };

  const loadChildren = async (directory: string): Promise<FsEntry[]> => {
    const outcome = await listRpc.call({ mount: mount.name, path: directory });
    if (!outcome.ok) throw new Error(outcome.error.message);
    return (outcome.value as ListResult).entries;
  };

  const openEntry = async (entry: FsEntry, target: string) => {
    if (entry.kind === 'dir') {
      navigate(target);
      return;
    }
    if (entry.kind === 'file') {
      props.onOpenFile(target);
      return;
    }
    if (entry.kind === 'link') {
      const outcome = await statRpc.call({ mount: mount.name, path: target });
      if (!outcome.ok) {
        props.onError(outcome.error.message);
        return;
      }
      const kind = (outcome.value as StatResult).kind;
      if (kind === 'dir') navigate(target);
      else if (kind === 'file') props.onOpenFile(target);
      else props.onError(`${displayPath(target)} is not a file or a folder`);
      return;
    }
    props.onError(`${displayPath(target)} is not readable as a file`);
  };

  const runPrompt = async (value: string) => {
    if (prompt === null) return;
    setPending(true);
    setPromptError(null);
    let outcome: { ok: boolean; error?: { message: string } };
    if (prompt.kind === 'file') {
      try {
        await writeFile(props.pluginId, mount.name, childOf(path, value), '');
        outcome = { ok: true };
      } catch (cause) {
        outcome = { ok: false, error: { message: cause instanceof Error ? cause.message : String(cause) } };
      }
    } else if (prompt.kind === 'mkdir') {
      outcome = await mkdirRpc.call({ mount: mount.name, path: childOf(path, value) });
    } else {
      outcome = await renameRpc.call({
        mount: mount.name,
        from: prompt.target,
        to: childOf(parentOf(prompt.target), value),
      });
    }
    setPending(false);
    if (!outcome.ok) {
      setPromptError(outcome.error?.message ?? 'the file could not be created');
      return;
    }
    setPrompt(null);
    await listing.reload();
  };

  const remove = async () => {
    if (doomed === null) return;
    setPending(true);
    const outcome = await deleteRpc.call({ mount: mount.name, path: doomed });
    setPending(false);
    setDoomed(null);
    if (!outcome.ok) {
      props.onError(outcome.error.message);
      return;
    }
    await listing.reload();
  };

  const rowMenu = (entry: FsEntry): MenuItem[] => {
    const target = childOf(path, entry.name);
    return [
      {
        id: 'open',
        label: entry.kind === 'dir' ? 'Open' : 'Edit',
        onSelect: () => void openEntry(entry, target),
      },
      ...(entry.kind === 'file'
        ? [{ id: 'ask', label: 'Ask agent', onSelect: () => askAgent(composer, mount.name, target) }]
        : []),
      {
        id: 'download',
        label: entry.kind === 'dir' ? 'Download folder' : 'Download',
        onSelect: () => setPendingDownload(target),
      },
      {
        id: 'rename',
        label: 'Rename',
        onSelect: () => {
          setPromptError(null);
          setPrompt({ kind: 'rename', target });
        },
      },
      { id: 'copy-relative', label: 'Copy relative path', onSelect: () => void copy(target) },
      { id: 'copy', label: 'Copy path', onSelect: () => void copy(displayPath(target)) },
      { id: 'delete', label: 'Delete', danger: true, onSelect: () => setDoomed(target) },
    ];
  };

  const emptyMenu: MenuItem[] = [
    { id: 'mkdir', label: 'New folder', onSelect: () => { setPromptError(null); setPrompt({ kind: 'mkdir', target: '' }); } },
    { id: 'file', label: 'New file', onSelect: () => { setPromptError(null); setPrompt({ kind: 'file', target: '' }); } },
    { id: 'upload', label: 'Upload here', onSelect: () => fileInput.current?.click() },
    { id: 'download', label: 'Download folder', onSelect: () => setPendingDownload(path) },
    { id: 'refresh', label: 'Refresh', onSelect: () => void listing.reload() },
  ];

  if (!mount.connected) {
    return (
      <div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span class="text-xs text-ink/60">{mount.name} is not connected.</span>
        <Button variant="primary" onClick={props.onConnect}>
          Connect to {mount.host}
        </Button>
        <Button size="sm" onClick={props.onEditMount}>
          Edit mount
        </Button>
      </div>
    );
  }

  return (
    <div class="flex h-full min-h-0 flex-col">
      <BrowserToolbar
        path={path}
        loading={listing.loading}
        onUp={() => navigate(parentOf(path))}
        onRefresh={() => void listing.reload()}
        onNavigate={navigate}
        onUpload={() => fileInput.current?.click()}
        onNewFolder={() => {
          setPromptError(null);
          setPrompt({ kind: 'mkdir', target: '' });
        }}
        onNewFile={() => {
          setPromptError(null);
          setPrompt({ kind: 'file', target: '' });
        }}
        onTerminal={props.onOpenTerminal}
        onEditMount={props.onEditMount}
      />
      <div class="flex min-h-10 flex-none items-center gap-2 border-b border-ink/10 px-2">
        <SearchInput value={filter} onChange={setFilter} ariaLabel="Filter this folder" placeholder="Filter this folder" />
        <span class="ml-auto font-mono text-[10px] text-ink/40">
          {countLabel(ordered(listing.entries, sort).filter((entry) => matchesFilter(entry.name, filter)).length)}
        </span>
      </div>

      <input
        ref={fileInput}
        type="file"
        multiple
        class="hidden"
        onChange={(event) => {
          const files = [...(event.currentTarget.files ?? [])];
          event.currentTarget.value = '';
          void uploads.enqueue(files);
        }}
      />

      {listing.error ? (
        <div class="p-2">
          <InlineError>{listing.error}</InlineError>
        </div>
      ) : null}

      <FileTable
        ariaLabel={`${mount.name} ${displayPath(path)}`}
        rootPath={path}
        entries={listing.entries}
        sort={sort}
        filter={filter}
        loading={listing.loading}
        truncated={listing.truncated}
        emptyLabel={filter ? 'No entry matches the filter.' : 'This folder is empty.'}
        emptyMenu={emptyMenu}
        menuFor={rowMenu}
        onSort={(key) => setSort(toggleSort(sort, key))}
        onOpen={(entry, target) => void openEntry(entry, target)}
        loadChildren={loadChildren}
      />

      <UploadStatus
        items={uploads.items}
        onCancel={uploads.cancel}
        onCancelAll={uploads.cancelAll}
        onClear={uploads.clearFinished}
      />

      <NameDialog
        open={prompt !== null}
        title={prompt?.kind === 'rename' ? 'Rename' : prompt?.kind === 'file' ? 'New file' : 'New folder'}
        label="Name"
        initial={prompt?.kind === 'rename' ? (prompt.target.split('/').pop() ?? '') : ''}
        confirmLabel={prompt?.kind === 'rename' ? 'Rename' : 'Create'}
        pending={pending}
        error={promptError}
        onCancel={() => {
          setPrompt(null);
          setPromptError(null);
        }}
        onConfirm={(value) => void runPrompt(value)}
      />

      <AlertDialog
        open={doomed !== null}
        title="Delete this entry?"
        message={`${doomed ?? ''} is removed on the server. Directories are deleted recursively.`}
        confirmLabel="Delete"
        danger
        pending={pending}
        onConfirm={() => void remove()}
        onCancel={() => setDoomed(null)}
      />

      <AlertDialog
        open={pendingDownload !== null}
        title="Download?"
        message={
          pendingDownload === ''
            ? 'The folder is streamed as a ZIP archive.'
            : 'The entry is streamed from the server; a folder arrives as a ZIP archive.'
        }
        confirmLabel="Download"
        onConfirm={() => {
          if (pendingDownload !== null) triggerDownload(pendingDownload);
          setPendingDownload(null);
        }}
        onCancel={() => setPendingDownload(null)}
      />
    </div>
  );
}
