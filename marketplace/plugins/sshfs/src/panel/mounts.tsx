/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The mounts rail: one row per saved mount, grouped by its `group` label.
 *
 * The rail owns no connection state of its own — a row's dot is whatever the
 * server last reported, which is what makes a mount that died in the
 * background show as disconnected without this component polling.
 */

import { useState } from 'preact/hooks';
import type { ConfigView } from '../protocol';
import { Button } from '@kabmo-labs/kabmo-ui/components';
import { readCollapsedGroups, writeCollapsedGroups } from './storage';

export interface MountsListProps {
  configs: ConfigView[];
  selected: string | null;
  busy: string | null;
  onSelect: (name: string) => void;
  onAdd: () => void;
  onEdit: (view: ConfigView) => void;
  onToggle: (view: ConfigView) => void;
  onExport: () => void;
  onImport: () => void;
  onMcp: () => void;
}

const DEFAULT_GROUP = 'Default';

function groupsOf(configs: ConfigView[]): Array<{ name: string; rows: ConfigView[] }> {
  const grouped = new Map<string, ConfigView[]>();
  for (const config of configs) {
    const group = config.group ?? DEFAULT_GROUP;
    const rows = grouped.get(group) ?? [];
    rows.push(config);
    grouped.set(group, rows);
  }
  return [...grouped.entries()]
    .map(([name, rows]) => ({ name, rows: rows.sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function MountsList(props: MountsListProps) {
  const [collapsed, setCollapsed] = useState<string[]>(() => readCollapsedGroups());
  const groups = groupsOf(props.configs);

  const toggleGroup = (name: string) => {
    setCollapsed((current) => {
      const next = current.includes(name) ? current.filter((entry) => entry !== name) : [...current, name];
      writeCollapsedGroups(next);
      return next;
    });
  };

  return (
    <div class="flex h-full min-h-0 w-full flex-col">
      <div class="flex min-h-10 flex-none items-center gap-1 border-b border-ink/10 px-2">
        <span class="text-[10px] font-semibold uppercase tracking-wider text-ink/50">Mounts</span>
        <span class="ml-auto flex items-center gap-0.5">
          <Button size="xs" onClick={props.onMcp} ariaLabel="Agent MCP config" title="Agent MCP config">
            MCP
          </Button>
          <Button size="xs" onClick={props.onImport} ariaLabel="Import mounts" title="Import mounts">
            ⤒
          </Button>
          <Button size="xs" onClick={props.onExport} ariaLabel="Export mounts" title="Export mounts">
            ⤓
          </Button>
          <Button size="xs" onClick={props.onAdd} ariaLabel="Add mount" title="Add mount">
            +
          </Button>
        </span>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto p-1">
        {groups.length === 0 ? (
          <div class="p-3 text-[11px] leading-relaxed text-ink/50">
            No mounts yet. Add one with the host, the SSH user and the remote root you want to browse.
          </div>
        ) : null}

        {groups.map((group) => {
          const isOpen = !collapsed.includes(group.name);
          return (
            <div key={group.name} class="mb-1">
              <button
                type="button"
                class="flex w-full items-center gap-1 rounded px-1 py-1 text-left text-[10px] font-semibold uppercase tracking-wider text-ink/45 hover:bg-ink/5"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(group.name)}
              >
                <span class="font-mono">{isOpen ? '▾' : '▸'}</span>
                <span class="truncate">{group.name}</span>
                <span class="ml-auto font-mono text-ink/30">{group.rows.length}</span>
              </button>

              {isOpen
                ? group.rows.map((view) => {
                    const active = props.selected === view.name;
                    const busy = props.busy === view.name;
                    return (
                      <div
                        key={view.name}
                        class={`flex flex-col rounded-md border px-2 py-1.5 ${
                          active ? 'border-ink/25 bg-ink/5' : 'border-transparent hover:bg-ink/5'
                        }`}
                      >
                        <button
                          type="button"
                          class="flex w-full items-center gap-1.5 text-left"
                          onClick={() => props.onSelect(view.name)}
                          onDblClick={() => props.onEdit(view)}
                          title={`${view.user ? `${view.user}@` : ''}${view.host}${view.port ? `:${view.port}` : ''}`}
                        >
                          <span
                            role="img"
                            aria-label={view.connected ? 'Connected' : 'Disconnected'}
                            class={`inline-block h-1.5 w-1.5 flex-none rounded-full ${
                              view.connected ? 'bg-success' : 'bg-ink/25'
                            }`}
                          />
                          <span class="min-w-0 flex-1 truncate text-xs text-ink">{view.name}</span>
                          {view.hasPassword ? <span class="text-[9px] text-ink/35">🔑</span> : null}
                        </button>
                        <div class="flex items-center gap-1 pl-3 pt-0.5">
                          <span class="min-w-0 flex-1 truncate font-mono text-[10px] text-ink/40">{view.host}</span>
                          <button
                            type="button"
                            class="rounded px-1 text-[10px] text-ink/55 hover:bg-ink/10 hover:text-ink"
                            disabled={busy}
                            onClick={() => props.onToggle(view)}
                          >
                            {busy ? '…' : view.connected ? 'Disconnect' : 'Connect'}
                          </button>
                        </div>
                      </div>
                    );
                  })
                : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
