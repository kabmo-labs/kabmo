/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The strip above the working area: the rail toggle, one chip per CONNECTED
 * mount, and the browser/editor/terminal tabs.
 *
 * Connected mounts are chips because the alternative — going back to the rail
 * to switch servers — is the difference between one click and three when two
 * hosts are being compared. A disconnected mount is not a chip: clicking it
 * would suggest it can show files.
 */

import type { ConfigView } from '../protocol';

export interface StripTab {
  key: string;
  kind: 'file' | 'terminal';
  mount: string;
  path?: string;
  title: string;
}

export interface TabStripProps {
  tabs: readonly StripTab[];
  active: string | null;
  mounts: readonly ConfigView[];
  selected: string | null;
  railHidden: boolean;
  onToggleRail: () => void;
  onSelectMount: (name: string) => void;
  onBrowse: () => void;
  onOpenTab: (tab: StripTab) => void;
  onCloseTab: (key: string) => void;
}

export function TabStrip(props: TabStripProps) {
  const connected = props.mounts.filter((mount) => mount.connected);
  return (
    <div class="flex min-h-9 flex-none items-center gap-0.5 overflow-x-auto border-b border-ink/10 px-1">
      <button
        type="button"
        class="rounded px-1.5 py-1 text-[11px] text-ink/60 hover:bg-ink/5 hover:text-ink"
        aria-label={props.railHidden ? 'Show the mounts rail' : 'Hide the mounts rail'}
        aria-pressed={!props.railHidden}
        title={props.railHidden ? 'Show mounts' : 'Hide mounts'}
        onClick={props.onToggleRail}
      >
        ☰
      </button>

      {connected.length > 0 ? <span class="mx-1 h-4 w-px flex-none bg-ink/10" aria-hidden="true" /> : null}
      {connected.map((mount) => (
        <button
          key={mount.name}
          type="button"
          class={`max-w-32 truncate rounded px-1.5 py-1 text-[11px] ${
            props.selected === mount.name ? 'bg-ink/10 text-ink' : 'text-ink/60 hover:bg-ink/5'
          }`}
          onClick={() => props.onSelectMount(mount.name)}
          title={`${mount.user ? `${mount.user}@` : ''}${mount.host}`}
        >
          {mount.name}
        </button>
      ))}

      {connected.length > 0 ? <span class="mx-1 h-4 w-px flex-none bg-ink/10" aria-hidden="true" /> : null}

      <button
        type="button"
        class={`rounded px-2 py-1 text-[11px] ${props.active === null ? 'bg-ink/10 text-ink' : 'text-ink/60 hover:bg-ink/5'}`}
        onClick={props.onBrowse}
      >
        Browser
      </button>

      {props.tabs.map((tab) => (
        <span
          key={tab.key}
          class={`flex items-center gap-1 rounded px-1.5 py-1 text-[11px] ${
            props.active === tab.key ? 'bg-ink/10 text-ink' : 'text-ink/60 hover:bg-ink/5'
          }`}
        >
          <button
            type="button"
            class="max-w-40 truncate"
            onClick={() => props.onOpenTab(tab)}
            title={`${tab.mount}${tab.path ? `:${tab.path}` : ''}`}
          >
            {tab.kind === 'terminal' ? '>_ ' : ''}
            {tab.title}
          </button>
          <button
            type="button"
            class="rounded text-ink/40 hover:bg-ink/10 hover:text-ink"
            aria-label={`Close ${tab.title}`}
            onClick={() => props.onCloseTab(tab.key)}
          >
            ×
          </button>
        </span>
      ))}
    </div>
  );
}
