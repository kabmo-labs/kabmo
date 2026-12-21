/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone header's `⋯` menu: the controls that do not need a slot.
 *
 * Reload is rare, and costs 36px of a header already sharing 320–412px between
 * the wordmark, the session title and the controls used mid-conversation.
 *
 * This is the same answer the sidebar toolbar reached when its row ran out of
 * room (`ToolbarOverflowMenu`): hiding a control outright makes it unreachable
 * at one width, and letting the row overflow hides it behind a scroll with
 * nothing on screen to say so. A menu keeps it one click away and names it in
 * words rather than as a glyph.
 *
 */

import { Ellipsis, RefreshCw } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useOnClickOutside } from '@/client/hooks/ui/on-click-outside';
import { PluginIdProvider } from '@kabmo-labs/kabmo-ui';
import { requestOpenPanel } from '@/shared/lib/workspace/panel-open';
import { CONTROL_BOX } from '@/client/lib/ui/control-plate';
import { NAVBAR_CONTROL } from '@/client/hooks/ui/navbar-controls';
import type { HeaderEntry } from '@/client/components/common/header-panel-buttons/entries';

const ROW_CLASS =
  'w-full text-left px-3 py-2 flex items-center gap-2 transition-colors text-ink/75 hover:bg-ink/5 hover:text-ink cursor-pointer';

/**
 * `entries` are the plugin header entries the row could not hold.
 *
 * They are ACTION entries only — a dropdown needs its trigger's anchor and a
 * static readout has no action, so neither can become a menu row. Here the
 * action is the same one the row would have performed: the panel key travels on
 * the same event, and the layout opens it wherever the user placed it.
 */
export function HeaderMoreMenu({
  entries = [],
  hidden = [],
}: {
  entries?: HeaderEntry[];
  /** Controls the user switched off; their rows are gone from this menu too. */
  hidden?: string[];
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useOnClickOutside(rootRef, () => setOpen(false));

  // The open flag is mirrored into a ref so the Escape listener can be bound
  // ONCE, at mount. Binding it from an effect keyed on `open` lost the first
  // keypress after the click that opened the menu.
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const doc = globalThis.document;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || !openRef.current) return;
      setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => doc.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={`${CONTROL_BOX.mobile} transition-colors cursor-pointer ${
          open ? 'bg-ink/10 text-ink' : 'text-ink hover:bg-ink/5 active:bg-ink/10'
        }`}
        title="More actions"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Ellipsis size={18} />
      </button>

      {open && (
        <div
          role="menu"
          className="glass-popover absolute right-0 top-full mt-1 w-44 bg-paper border border-ink/15 rounded-xl shadow-lg z-50 py-1 text-xs"
        >
          {!hidden.includes(NAVBAR_CONTROL.reload) && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                window.location.reload();
              }}
              className={ROW_CLASS}
            >
              <RefreshCw size={14} />
              <span>Reload page</span>
            </button>
          )}

          {entries.map((entry) => (
            <button
              key={entry.pluginId}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                if (entry.opensPanelKey) requestOpenPanel(entry.opensPanelKey);
              }}
              className={ROW_CLASS}
              // The row IS the plugin's readout — naming it twice (a label plus
              // the same figures) was what the first cut rendered. The title is
              // the accessible name and the tooltip, exactly as it is on the
              // button this row stands in for.
              title={entry.title}
              aria-label={entry.title}
            >
              {/* Scoped to its plugin: `useRpc` and `useRealtime` read the id
                  from this provider, so without it a folded entry would render
                  a dash over a live figure. */}
              <PluginIdProvider pluginId={entry.pluginId}>
                <entry.Trigger sessionId={null} workspacePath={null} />
              </PluginIdProvider>
            </button>
          ))}

        </div>
      )}
    </div>
  );
}
