/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useState } from 'preact/hooks';
import type { TerminalTab } from '@/client/hooks/workspace/terminal/tabs';
import { SearchSelect } from '@/client/components/common/search-select';

interface TerminalTabsProps {
  tabs: TerminalTab[];
  activeId: string;
  rootPath?: string;
  activeRepo: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onClose: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onAdopt: (id: string, shell: string) => void;
}

interface InventoryShell {
  id: string;
  shell: string;
  cwd: string;
  status: string;
}

/** Tab strip for the terminal panel, shared by desktop and phone widths. */
export function TerminalTabs({
  tabs,
  activeId,
  rootPath,
  activeRepo,
  onSelect,
  onAdd,
  onClose,
  onRename,
  onAdopt,
}: TerminalTabsProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [inventory, setInventory] = useState<InventoryShell[] | null>(null);

  const loadInventory = useCallback(async () => {
    const params = new URLSearchParams();
    if (rootPath) params.set('root', rootPath);
    if (activeRepo && activeRepo !== '.') params.set('repo', activeRepo);
    try {
      const response = await fetch(`/api/terminal/sessions${params.size ? `?${params}` : ''}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setInventory([]);
        return;
      }
      setInventory(Array.isArray(body.terminals) ? body.terminals as InventoryShell[] : []);
    } catch {
      setInventory([]);
    }
  }, [activeRepo, rootPath]);

  const adoptable = (inventory ?? []).filter((shell) => !tabs.some((tab) => tab.id === shell.id));
  const labelFor = (shell: InventoryShell) => `${shell.shell.split('/').pop() ?? shell.shell} · ${shell.cwd}`;

  return (
    <div className="relative flex items-center gap-1 border-b border-ink/10 bg-canvas px-2 py-1 overflow-x-auto" role="tablist" aria-label="Terminals">
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        const label = tab.name || 'shell';
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={active}
            className={`group flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${active ? 'border-ink/30 bg-paper text-ink' : 'border-transparent text-ink/60'}`}
          >
            {editing === tab.id ? (
              <input
                aria-label="Rename terminal"
                autoFocus
                defaultValue={tab.name}
                onBlur={(event) => {
                  onRename(tab.id, event.currentTarget.value);
                  setEditing(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    onRename(tab.id, event.currentTarget.value);
                    setEditing(null);
                  } else if (event.key === 'Escape') {
                    setEditing(null);
                  }
                }}
                className="w-24 bg-paper text-[11px] text-ink outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => onSelect(tab.id)}
                onDblClick={() => setEditing(tab.id)}
                className="max-w-36 truncate"
                title="Double-click to rename"
              >
                {label}
              </button>
            )}
            <button
              type="button"
              aria-label={`Close ${label}`}
              onClick={() => onClose(tab.id)}
              className="text-ink/40 hover:text-ink"
            >
              ×
            </button>
          </div>
        );
      })}
      <button
        type="button"
        aria-label="New terminal"
        title="New terminal"
        onClick={onAdd}
        className="shrink-0 rounded-md border border-ink/15 px-2 py-0.5 text-[11px] text-ink/75"
      >
        +
      </button>
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => {
            if (inventory === null) void loadInventory();
            else setInventory(null);
          }}
          className="rounded-md border border-ink/15 px-2 py-0.5 text-[11px] text-ink/75"
        >
          Attach
        </button>
        {inventory !== null && (
          <div className="absolute left-0 top-full z-30 mt-1 w-72 rounded-lg border border-ink/15 bg-paper p-2 shadow-lg">
            {adoptable.length === 0 ? (
              <p className="text-[11px] text-ink/55">No live shells to adopt in this scope.</p>
            ) : (
              <SearchSelect
                value=""
                allowEmpty={false}
                searchable={adoptable.length > 10}
                ariaLabel="Attach a live terminal"
                placeholder="Attach a live shell…"
                options={adoptable.map((shell) => ({ value: shell.id, label: labelFor(shell), hint: shell.status }))}
                onChange={(id) => {
                  const chosen = adoptable.find((shell) => shell.id === id);
                  if (chosen) onAdopt(chosen.id, chosen.shell);
                  setInventory(null);
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
