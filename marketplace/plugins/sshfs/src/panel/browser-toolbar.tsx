/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The browser's first row: navigate up, refresh, and the ADDRESS BAR.
 *
 * The address bar is a text field, Explorer-style: Enter jumps, Escape
 * restores, blur restores. It owns its own draft text so typing never fights
 * the listing's path; the committed value is the parent's `path`.
 */

import { useEffect, useState } from 'preact/hooks';
import { Button } from '@kabmo-labs/kabmo-ui/components';
import { displayPath } from '../paths';
import { parseRelativePath } from '../protocol';

export interface BrowserToolbarProps {
  path: string;
  loading: boolean;
  onUp: () => void;
  onRefresh: () => void;
  onNavigate: (path: string) => void;
  onUpload: () => void;
  onNewFolder: () => void;
  onNewFile: () => void;
  onTerminal: () => void;
  onEditMount: () => void;
}

export function BrowserToolbar(props: BrowserToolbarProps) {
  const [address, setAddress] = useState(displayPath(props.path));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAddress(displayPath(props.path));
    setError(null);
  }, [props.path]);

  const go = () => {
    const parsed = parseRelativePath(address);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    props.onNavigate(parsed.value);
  };

  return (
    <div class="flex min-h-10 flex-wrap items-center gap-1 border-b border-ink/10 px-2">
      <Button size="xs" disabled={props.path === ''} onClick={props.onUp} ariaLabel="Parent folder">
        ↑
      </Button>
      <Button size="xs" onClick={props.onRefresh} disabled={props.loading} ariaLabel="Refresh">
        {props.loading ? '…' : '↻'}
      </Button>

      <input
        value={address}
        aria-label="Remote path"
        spellcheck={false}
        class={`min-w-40 flex-1 rounded border bg-paper px-2 py-1 font-mono text-[11px] text-ink outline-none focus:border-ink/40 ${
          error ? 'border-error' : 'border-ink/15'
        }`}
        onInput={(event) => {
          setAddress(event.currentTarget.value);
          setError(null);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            // The host's own key handlers must not also see an Enter meant for
            // this field (they drive the composer and dialogs).
            event.stopPropagation();
            go();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setAddress(displayPath(props.path));
            setError(null);
          }
        }}
        onBlur={() => setAddress(displayPath(props.path))}
      />

      <Button size="xs" onClick={props.onUpload}>
        Upload
      </Button>
      <Button size="xs" onClick={props.onNewFolder}>
        New folder
      </Button>
      <Button size="xs" onClick={props.onNewFile}>
        New file
      </Button>
      <Button size="xs" onClick={props.onTerminal}>
        Terminal
      </Button>
      <Button size="xs" onClick={props.onEditMount} ariaLabel="Edit mount">
        ⚙
      </Button>
      {error ? <div class="w-full text-[10px] text-error-text">{error}</div> : null}
    </div>
  );
}
