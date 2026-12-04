/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The left dock's view stack: the view on screen, plus the ones kept mounted.
 *
 * The left column used to be the session sidebar and nothing else. It is a DOCK
 * now, exactly like the right column: a stack of views with one on screen.
 *
 * Two rules are load-bearing, and each is a bug if dropped:
 *
 * - **A view is never responsible for the column's furniture.** The Settings ·
 *   About strip, the update popup and the About modal belong to the COLUMN
 *   (`LeftColumn`), not to this stack: a plugin panel on the same dock must not
 *   take away the only visible way into Settings. That is also what lets the
 *   strip span the rail and the body together, which is where it belongs.
 * - **The session list stays MOUNTED while another view is on screen**, hidden
 *   with CSS, the way the right stack keeps its views: its folder expansion,
 *   scroll position and batch selection must survive a look at another view. A
 *   plugin panel is mounted only while it is the active one — a hidden plugin is
 *   a component nobody is looking at.
 */

import { Suspense } from 'preact/compat';
import type { ReactNode } from 'preact/compat';
import { PluginPanelBody } from '@/client/components/workspace/plugin-panel/resolve';
import { usePanelCatalog } from '@/client/components/workspace/plugin-panel/catalog';
import type { PanelBodyProps } from '@/client/components/workspace/panels/builtin';
import { PanelHostProvider } from '@kabmo-labs/kabmo-ui';
import type { AgentStreamStatus } from '@/shared/lib/chat/omp/status';

interface LeftDockViewProps {
  className?: string;
  /** The view on screen. A stored id naming a vanished panel falls back. */
  activeView: string;
  /**
   * A rail hover preview: draw THIS view in place of `activeView` without
   * pretending it was selected. `active` still follows the selection, so a
   * preview never takes focus or flips a stored flag; `enabled` follows the
   * drawn view, so the previewed view can read its data.
   */
  preview?: string | null;
  onClose?: () => void;
  appSettings?: Record<string, any>;
  streamStatus?: AgentStreamStatus;
  refreshKey?: number;
  onRefresh?: () => void;
  onOpenFile?: (file: unknown) => void;
  /** The active session, handed to a built-in view placed here. */
  sessionId?: string | null;
  /** The active workspace root, handed to a built-in view placed here. */
  rootPath?: string;
  /** Whether a workspace folder is open; a view that reads the tree is inert without one. */
  hasActiveContext?: boolean;
  /**
   * The column navigates by a tab strip, so its chip already names this view;
   * see `panel-header/title-policy.tsx`.
   */
  tabsMode?: boolean;
}

/**
 * The views are `lazy()` (the session list is its own chunk), so the stack needs
 * a boundary of its own: Preact THROWS the pending promise out of the tree when
 * a lazy child suspends with no `<Suspense>` above it, which is a blank page
 * rather than a loading state — measured with the whole app failing to mount.
 */
function DockSuspense({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="h-full flex items-center justify-center text-ink/40">
          <span className="text-xs font-mono">Loading…</span>
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

export function LeftDockView({
  className = '',
  activeView,
  preview = null,
  onClose,
  appSettings = {},
  streamStatus,
  refreshKey = 0,
  onRefresh,
  onOpenFile,
  sessionId,
  rootPath,
  hasActiveContext = false,
  tabsMode = false,
}: LeftDockViewProps) {
  const catalog = usePanelCatalog('left');
  const drawnView = preview ?? activeView;
  const drawn = catalog.find((panel) => panel.id === drawnView);

  const body: PanelBodyProps = {
    className: 'w-full h-full',
    enabled: true,
    active: true,
    refreshKey,
    ...(sessionId !== undefined ? { sessionId } : {}),
    ...(rootPath ? { rootPath } : {}),
    ...(onRefresh ? { onRefresh } : {}),
    ...(onOpenFile ? { onOpenFile } : {}),
    ...(onClose ? { onClose } : {}),
    appSettings,
    ...(streamStatus ? { streamStatus } : {}),
    layout: 'desktop',
    tabsMode,
  };

  return (
    // `aside`, not a `div`: this IS the sidebar landmark — the session list
    // lives here — and the browser specs address it as one (`aside` scopes a
    // query to the sidebar rather than to the whole page). The dock body was a
    // `div` for one revision and two specs went red on it.
    //
    // It sits OUTSIDE the Suspense boundary on purpose: the boundary replaces
    // its children with a loading state, so an aside inside it vanished for as
    // long as the session list's chunk took to load — the column lost its
    // landmark (and its open/closed class) on every cold mount. The fallback is
    // the body's content, never the body itself.
    <aside className={`relative h-full ${className}`}>
      <DockSuspense>
        {catalog.map((panel) => {
          const isActive = panel.id === activeView;
          const isDrawn = panel.id === drawnView;
          if (!panel.builtin && !isActive && !isDrawn) return null;
          // A built-in view that reads the working tree is inert until a folder
          // is open — the same data rule the right stack applies. A view that
          // reads the SESSION (todo, plan, usage, either browser) is not gated.
          // A previewed view is ENABLED (it can read while it is looked at) but
          // never `active`: activation drives focus and subscriptions, and a
          // pointer crossing the rail must not take the keyboard.
          const viewBody: PanelBodyProps = {
            ...body,
            active: isActive,
            enabled: (isActive || isDrawn) && (panel.requiresWorkspace ? hasActiveContext : true),
          };
          return (
            // `data-panel-chrome`, like the right column's slot: a plugin
            // placed on the LEFT draws its own `bg-paper` root too, and the
            // column it lands in is chrome — one marker, both columns.
            <div
              key={panel.id}
              data-panel-chrome=""
              className={isDrawn ? 'w-full h-full' : 'hidden'}
            >
              <PanelHostProvider value={viewBody}>{panel.render(viewBody)}</PanelHostProvider>
            </div>
          );
        })}
        {/* The selection names a panel that is switched off, uninstalled, or
            whose bundle has not loaded — a notice, never a blank column. The
            session list is always drawable, so it is never this case. */}
        {!drawn ? (
          <div data-panel-chrome="" className="w-full h-full">
            <PluginPanelBody panelKey={drawnView} />
          </div>
        ) : null}
      </DockSuspense>
    </aside>
  );
}
