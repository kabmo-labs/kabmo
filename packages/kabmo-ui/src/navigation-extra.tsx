/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Navigation that has a hierarchy or a document position: a tree, an
 * application menu bar and in-page anchors. Split from `navigation.tsx` for
 * the file ceiling; the public entry re-exports both.
 */

import type { ComponentChildren } from 'preact';

export interface TreeNode {
  id: string;
  label: string;
  children?: readonly TreeNode[];
  disabled?: boolean;
}

export interface TreeViewProps {
  nodes: readonly TreeNode[];
  expanded: readonly string[];
  onToggle: (id: string) => void;
  selected?: string | null;
  onSelect?: (id: string) => void;
  ariaLabel: string;
}

/** A hierarchical list with explicit expand/collapse. */
export function TreeView({ nodes, expanded, onToggle, selected = null, onSelect, ariaLabel }: TreeViewProps) {
  const renderNodes = (entries: readonly TreeNode[], depth: number): ComponentChildren => (
    <ul role="group" class="flex flex-col gap-0.5">
      {entries.map((node) => {
        const open = expanded.includes(node.id);
        const hasChildren = Boolean(node.children?.length);
        return (
          <li
            key={node.id}
            role="treeitem"
            aria-level={depth + 1}
            aria-expanded={hasChildren ? open : undefined}
            aria-selected={selected === node.id}
          >
            <div class="flex items-center gap-1" style={{ paddingLeft: `${depth * 12}px` }}>
              {hasChildren ? (
                <button
                  type="button"
                  aria-label={open ? `Collapse ${node.label}` : `Expand ${node.label}`}
                  onClick={() => onToggle(node.id)}
                  class="w-3 flex-none text-center font-mono text-[10px] text-ink/45 hover:text-ink"
                >
                  {open ? '▾' : '▸'}
                </button>
              ) : (
                <span class="w-3 flex-none" />
              )}
              <button
                type="button"
                data-tree-item=""
                disabled={node.disabled}
                onClick={() => onSelect?.(node.id)}
                onKeyDown={(event) => {
                  const moves = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
                  if (moves.includes(event.key)) {
                    event.preventDefault();
                    const tree = event.currentTarget.closest('[role="tree"]');
                    const items = [...(tree?.querySelectorAll<HTMLButtonElement>('[data-tree-item]') ?? [])];
                    if (items.length === 0) return;
                    const index = items.indexOf(event.currentTarget);
                    const next =
                      event.key === 'ArrowDown'
                        ? Math.min(items.length - 1, index + 1)
                        : event.key === 'ArrowUp'
                          ? Math.max(0, index - 1)
                          : event.key === 'Home'
                            ? 0
                            : items.length - 1;
                    items[next]?.focus();
                  } else if (hasChildren && event.key === 'ArrowRight' && !open) {
                    event.preventDefault();
                    onToggle(node.id);
                  } else if (hasChildren && event.key === 'ArrowLeft' && open) {
                    event.preventDefault();
                    onToggle(node.id);
                  }
                }}
                class={`min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-xs disabled:cursor-default disabled:opacity-40 ${
                  selected === node.id ? 'bg-ink/8 text-ink' : 'text-ink/70 hover:bg-ink/5 hover:text-ink'
                }`}
              >
                {node.label}
              </button>
            </div>
            {hasChildren && open ? renderNodes(node.children!, depth + 1) : null}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div role="tree" aria-label={ariaLabel} class="flex flex-col">
      {renderNodes(nodes, 0)}
    </div>
  );
}

export interface MenuBarItem {
  id: string;
  label: string;
  disabled?: boolean;
  onSelect: () => void;
}

/** A horizontal application menu bar. */
export function MenuBar({ items, ariaLabel = 'Menu' }: { items: readonly MenuBarItem[]; ariaLabel?: string }) {
  return (
    <div role="menubar" aria-label={ariaLabel} class="flex items-center gap-0.5">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onKeyDown={(event) => {
            const moves = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
            if (!moves.includes(event.key)) return;
            event.preventDefault();
            const bar = event.currentTarget.parentElement;
            const rows = [...(bar?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])];
            if (rows.length === 0) return;
            const index = rows.indexOf(event.currentTarget);
            const next =
              event.key === 'ArrowRight'
                ? Math.min(rows.length - 1, index + 1)
                : event.key === 'ArrowLeft'
                  ? Math.max(0, index - 1)
                  : event.key === 'Home'
                    ? 0
                    : rows.length - 1;
            rows[next]?.focus();
          }}
          onClick={item.onSelect}
          class="cursor-pointer rounded px-2 py-1 text-xs text-ink/70 hover:bg-ink/5 hover:text-ink disabled:cursor-default disabled:opacity-40"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export interface AnchorNavItem {
  id: string;
  label: string;
}

export interface AnchorNavProps {
  items: readonly AnchorNavItem[];
  activeId?: string | null;
  ariaLabel: string;
}

/** A list of in-page anchors, with the current section marked. */
export function AnchorNav({ items, activeId = null, ariaLabel }: AnchorNavProps) {
  return (
    <nav aria-label={ariaLabel} class="flex flex-col gap-0.5 border-l border-ink/10">
      {items.map((item) => (
        <a
          key={item.id}
          href={`#${item.id}`}
          aria-current={item.id === activeId ? 'location' : undefined}
          class={`-ml-px border-l-2 px-2 py-1 text-xs transition-colors ${
            item.id === activeId ? 'border-ink font-medium text-ink' : 'border-transparent text-ink/55 hover:text-ink'
          }`}
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
}
