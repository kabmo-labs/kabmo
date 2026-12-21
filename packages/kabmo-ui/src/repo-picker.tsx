/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The nested-repo picker, shared by the host's own panels and by plugins.
 *
 * It is in the KIT rather than in the host because both ends must draw the same
 * control: a plugin panel's header and the Files panel's toolbar describe the
 * same working tree, and a second implementation would drift on the things that
 * matter — the label for the root itself, the checkmark, what refresh does.
 *
 * The kit has no icon dependency (its only dependencies are `preact` and the
 * SDK), so every glyph here is an inline `<svg>` with `currentColor` paint. That
 * is also why it carries its own outside-click handling: the host's
 * `useOnClickOutside` is not reachable from a published package.
 *
 * The rows are the discovered repos of the CURRENT root, and `'.'` is always
 * among them — the root is a legitimate choice even when it is not itself a
 * repository, because a folder of nested repos is a normal workspace.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { RepoScopeHandle } from './repo';

export interface RepoPickerProps {
  /** The scope to draw and write. Pass `useRepoScope()`'s handle. */
  scope: RepoScopeHandle;
  /** Extra classes for the trigger, for a host that sizes its own toolbar. */
  className?: string;
  /** Hide the picker entirely (no workspace root to describe). */
  disabled?: boolean;
  /**
   * A row under the list that opens a larger surface (the host's repo manager).
   *
   * Optional because it is HOST chrome: Kabmo opens a modal with grouping
   * and per-repo state, which a plugin has no equivalent of. Absent, no row is
   * drawn — the picker never promises an interaction it does not have, the same
   * rule the navbar's header slots follow.
   */
  onManage?: () => void;
  /** The manage row's label. Only read when `onManage` is given. */
  manageLabel?: string;
  /**
   * A row ABOVE the manage row that opens the host's folder picker, so a
   * directory that is not a repository can become the scope.
   *
   * Host chrome, like `onManage`: the kit has no directory listing service, and
   * which folders are legal is the host's rule (this host confines the walk to
   * the workspace root). Absent, no row is drawn.
   */
  onSelectFolder?: () => void;
  /** The select-folder row's label. Only read when `onSelectFolder` is given. */
  selectFolderLabel?: string;
}

/** One inline glyph. `currentColor` so it follows the theme with no CSS. */
function Glyph({ path, size = 12, spin = false }: { path: string; size?: number; spin?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      // The host's colour mode paints a glyph by its `lucide-<name>` class —
      // that class is how the app maps a glyph to its hue, or to the signal it
      // stands for (`check` success). This kit copies the host's own lucide
      // geometry, so carrying its class is what keeps a plugin's picker the
      // same colour as the host picker beside it.
      class={`lucide lucide-${ICON_NAME[path] ?? 'circle'} ${spin ? 'animate-spin flex-shrink-0' : 'flex-shrink-0'}`}
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

const ICON = {
  folder: 'M4 20h16a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-7l-2-2H4a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1z',
  chevron: 'M6 9l6 6 6-6',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  refresh: 'M3 12a9 9 0 0 1 15.5-6.2M21 12a9 9 0 0 1-15.5 6.2M3 4v5h5M21 20v-5h-5',
  check: 'M20 6L9 17l-5-5',
  manage: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
} as const;

/** The lucide icon each shape is, which is also the host's colour-mode key. */
const ICON_NAME: Record<string, string> = {
  [ICON.folder]: 'folder',
  [ICON.chevron]: 'chevron-down',
  [ICON.search]: 'search',
  [ICON.refresh]: 'refresh-cw',
  [ICON.check]: 'check',
  [ICON.manage]: 'settings',
};

/**
 * Width the list opens at, and the padding kept between it and the viewport.
 *
 * 224px (`w-56`) fitted only a basename: a nested repo's whole path is what a
 * row shows (`repo-label` keeps it whole so `jns6_5/token` and `jns7/token`
 * differ), and a 40-character path truncates at 224px even on a 1440px screen.
 * The cap below is a reading measure, not a panel width — the list is portaled
 * so a 268px Source Control column no longer clips it.
 */
const MENU_WIDTH_PX = 352;
const MENU_GAP_PX = 6;
const VIEWPORT_PAD_PX = 8;

interface MenuAnchor {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

/**
 * The fixed rectangle the portaled list occupies, from the trigger's own box.
 *
 * The trigger sits in a panel that clips its children (`overflow: hidden` on
 * the resizer's panel), so the list is a `position: fixed` child of `<body>`:
 * measured here, otherwise the wider list is cut at the panel's edge. The left
 * edge is clamped so the trigger at the column's right still opens a full-width
 * list on screen, and the height stops at the viewport's bottom.
 */
function anchorFor(trigger: HTMLElement | null): MenuAnchor | null {
  if (!trigger) return null;
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(MENU_WIDTH_PX, window.innerWidth - VIEWPORT_PAD_PX * 2);
  const left = Math.max(VIEWPORT_PAD_PX, Math.min(rect.left, window.innerWidth - width - VIEWPORT_PAD_PX));
  const top = rect.bottom + MENU_GAP_PX;
  return { top, left, width, maxHeight: Math.max(120, window.innerHeight - top - VIEWPORT_PAD_PX) };
}

export function RepoPicker({
  scope,
  className,
  disabled = false,
  onManage,
  manageLabel = 'Manage repositories…',
  onSelectFolder,
  selectFolderLabel = 'Select folder…',
}: RepoPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Outside click closes. A published package cannot import the host's hook, and
  // a pointerdown listener is what a browser actually delivers for a click
  // outside a menu (a click listener misses a drag that ends elsewhere). The
  // list is portaled, so it is not inside the trigger's box and both are tested.
  useEffect(() => {
    const doc = globalThis.document;
    if (!open) return;
    const onDown = (event: globalThis.MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => doc.removeEventListener('pointerdown', onDown);
  }, [open]);

  // The list is `position: fixed`, so it does not move with the trigger: every
  // scroll (the panel's own included) and resize re-measures it. Capture phase
  // because a panel's scroll listener runs on the panel, not the window.
  useEffect(() => {
    const win = globalThis.window;
    if (!open) return;
    const reposition = () => setAnchor(anchorFor(triggerRef.current));
    reposition();
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      win.removeEventListener('resize', reposition);
      win.removeEventListener('scroll', reposition, true);
    };
  }, [open]);

  useEffect(() => {
    const doc = globalThis.document;
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      setQuery('');
      triggerRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => doc.removeEventListener('keydown', onKey);
  }, [open]);

  // `'.'` always leads, so the root is the first row whatever order discovery
  // returned. The rest keep discovery's order.
  //
  // The SELECTED repo may not be in that list: discovery answers `['.']` for a
  // root whose background walk has not finished (a reload, a rescan, a server
  // restart), while the session still holds a nested pick. Looking the
  // selection up from the list alone then drew the ROOT — the parent folder,
  // named as the workspace's own directory — as if the user had chosen it, and
  // the repo the panel was actually reading was not even offered. Keep the
  // active repo as a row of its own, named by the same rule the host uses for a
  // list row (the whole root-relative path, last segment in the trigger).
  const options = useMemo(() => {
    const rest = scope.rows.filter((row) => row.repo !== '.');
    const root = scope.rows.find((row) => row.repo === '.');
    const rows = root ? [root, ...rest] : rest;
    if (scope.repo !== '.' && !rows.some((row) => row.repo === scope.repo)) {
      const active = {
        repo: scope.repo,
        label: scope.repo,
        short: scope.repo.split('/').pop() || scope.repo,
      };
      rows.splice(root ? 1 : 0, 0, active);
    }
    return rows;
  }, [scope.rows, scope.repo]);

  const selected = options.find((row) => row.repo === scope.repo) ?? options[0];

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    // The LABEL is what is searched, not the path: a user types what they can
    // read, and for the root row the two differ ("Workspace" vs ".").
    return options.filter((row) => row.label.toLowerCase().includes(needle));
  }, [options, query]);

  // No root: there is no tree to describe, so the control says so rather than
  // offering a list that cannot be applied.
  if (disabled || !scope.root) {
    return (
      <span class={`inline-flex items-center gap-1.5 px-2 py-1 text-xs text-ink/40 ${className ?? ''}`} title="No workspace folder">
        <Glyph path={ICON.folder} />
        no workspace
      </span>
    );
  }

  return (
    <div class={`relative min-w-0 ${className ?? ''}`}>
      <button
        type="button"
        ref={triggerRef}
        onClick={() => {
          if (open) {
            setOpen(false);
            return;
          }
          setAnchor(anchorFor(triggerRef.current));
          setOpen(true);
        }}
        title="Switch git project"
        aria-haspopup="listbox"
        aria-expanded={open}
        class="flex items-center gap-1.5 min-w-0 max-w-full px-2 py-1 rounded transition-colors text-xs text-ink/80 font-medium hover:bg-ink/5"
      >
        <Glyph path={ICON.folder} />
        {/* No fixed cap: the label owns whatever the header leaves it and only
            ellipsizes when the panel is genuinely too narrow. `min-w-0` on both
            the button and the span is what lets the flex slot shrink below the
            text's natural width. */}
        <span class="truncate min-w-0" title={selected?.label}>
          {selected?.short ?? 'workspace root'}
        </span>
        <Glyph path={ICON.chevron} />
      </button>

      {open && anchor && createPortal(
        <div
          role="listbox"
          ref={menuRef}
          style={{
            position: 'fixed',
            top: `${anchor.top}px`,
            left: `${anchor.left}px`,
            width: `${anchor.width}px`,
            maxHeight: `${anchor.maxHeight}px`,
          }}
          class="bg-paper border border-ink/20 rounded-md shadow-lg z-50 flex flex-col overflow-hidden text-xs"
        >
          <div class="px-2 py-1.5 border-b border-ink/10 flex items-center gap-1.5 flex-shrink-0">
            <Glyph path={ICON.search} size={11} />
            <input
              type="text"
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search repos..."
              aria-label="Search repositories"
              title="Search repositories"
              class="w-full bg-transparent outline-none text-xs text-ink placeholder-ink/40"
              autoFocus
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                title="Clear search"
                class="text-ink/40 hover:text-ink"
              >
                ×
              </button>
            )}
            <button
              type="button"
              onClick={() => scope.refresh()}
              aria-label="Refresh nested repos"
              title="Refresh nested repos"
              disabled={scope.scanning}
              class="text-ink/40 hover:text-ink transition-colors disabled:opacity-40"
            >
              <Glyph path={ICON.refresh} size={11} spin={scope.scanning} />
            </button>
          </div>
          <div class="flex-1 min-h-0 max-h-48 overflow-y-auto scrollbar-overlay-container py-1">
            {filtered.length === 0 ? (
              <div class="px-3 py-2 text-ink/40 italic">No repos found</div>
            ) : (
              filtered.map((row) => (
                <button
                  key={row.repo}
                  type="button"
                  role="option"
                  aria-selected={scope.repo === row.repo}
                  onClick={() => {
                    scope.setRepo(row.repo);
                    setOpen(false);
                    setQuery('');
                  }}
                  title={row.label}
                  class="w-full text-left px-3 py-2 hover:bg-ink/5 flex items-center justify-between gap-2 transition-colors"
                >
                  <span class="truncate">{row.label}</span>
                  {scope.repo === row.repo && <Glyph path={ICON.check} />}
                </button>
              ))
            )}
          </div>
          {(onSelectFolder || onManage) && (
            <div class="border-t border-ink/10 flex-shrink-0">
              {onSelectFolder && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectFolder();
                    setOpen(false);
                    setQuery('');
                  }}
                  class="w-full text-left px-3 py-2 hover:bg-ink/5 flex items-center gap-2 transition-colors text-ink/80"
                >
                  <Glyph path={ICON.folder} size={12} />
                  <span>{selectFolderLabel}</span>
                </button>
              )}
              {onManage && (
                <button
                  type="button"
                  onClick={() => {
                    onManage();
                    setOpen(false);
                    setQuery('');
                  }}
                  class="w-full text-left px-3 py-2 hover:bg-ink/5 flex items-center gap-2 transition-colors text-ink/80"
                >
                  <Glyph path={ICON.manage} size={12} />
                  <span>{manageLabel}</span>
                </button>
              )}
            </div>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
