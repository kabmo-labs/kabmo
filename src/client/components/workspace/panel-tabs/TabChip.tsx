/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One chip of a panel column's tab strip.
 *
 * Extracted from `TabStrip` so the strip owns the ROW (the add control, the
 * scroller, the trailing actions) and this owns a single tab. The chip is the
 * only element in the strip that is both a control and a drag SOURCE, and both
 * facts carry a platform trap:
 *
 * - `draggable={false}` is indistinguishable from an attribute never written
 *   (Preact omits a `false` boolean), so the pinned chip's non-draggability is
 *   spelled `undefined` and a test can tell the two apart;
 * - when the strip is the window's drag region, the chip must opt OUT
 *   (`titlebar-no-drag`), or Windows turns it into a drag handle and its click
 *   never fires.
 */

import { X } from 'lucide-preact';
import type { TargetedDragEvent } from 'preact';
import type { ResolvedPanel } from '@/client/components/workspace/plugin-panel/catalog';
import { PanelMark } from '@/client/components/common/panel-mark';
import { PANEL_MARK_SIZE } from '@/shared/lib/workspace/right-panels';
import type { ControlLayout } from '@/client/lib/ui/control-plate';

export interface TabChipProps {
  panel: ResolvedPanel;
  isActive: boolean;
  /** The pinned view leads the column and cannot be closed or dragged. */
  closable: boolean;
  /** The strip adopts a new order; omitted means this strip is read-only. */
  reorderable: boolean;
  /** The chip being dragged right now, drawn dimmed. */
  dragging: boolean;
  /**
   * The strip is the window's drag region, so this chip must opt out of it.
   * Separate from `layout` on purpose: the drag opt-out is a WINDOW fact and
   * the density is a ROW fact, and one standing in for the other is how a chip
   * ends up 28px in a 56px row.
   */
  noDrag: boolean;
  /** Which density this chip draws at — the strip's own layout. */
  layout: ControlLayout;
  /**
   * Draw the connected tab language: full row height, body surface, 8px top
   * corners, one hover plate. The phone's LEFT drawer sets it; its right drawer
   * (the title bar) keeps the 36px chip, so this is a caller fact, not a
   * `layout` fact — both drawers report `mobile`.
   */
  connected: boolean;
  chipRef: (element: HTMLElement | null) => void;
  onSelect: () => void;
  onClose: () => void;
  onDragStart: (event: TargetedDragEvent<HTMLElement>) => void;
  onDragOver: (event: TargetedDragEvent<HTMLElement>) => void;
  onDrop: (event: TargetedDragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}

export function TabChip({
  panel,
  isActive,
  closable,
  reorderable,
  dragging,
  noDrag,
  layout,
  connected,
  chipRef,
  onSelect,
  onClose,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: TabChipProps) {
  const label = panel.label || panel.title;
  return (
    // The wrapper is the strip's own flex cell AND the drag opt-out for
    // everything inside it: `app-region` inherits, so marking the chip's
    // controls one at a time is how a future control gets forgotten.
    <div
      className={`group relative flex flex-none ${connected ? 'items-stretch pt-0.5' : 'items-center'}${noDrag ? ' titlebar-no-drag' : ''}`}
    >
      {/* ONE hover plate, not the chip tint plus a tail: the chip and the tail
          used to be two boxes, so their rounded/full-width junction showed a
          patahan on hover. This plate spans the connected row (minus the 2px
          top inset) and draws BEHIND the chip (the positioned chip comes after
          it). Its fill is opaque — the strip's composite plus the 5% hover tint
          — so it also hides the strip's bottom hairline. A chip strip (the
          phone's right drawer) keeps the chip's own hover tint and no plate. */}
      {connected && !isActive ? (
        <span
          aria-hidden="true"
          data-panel-tab-hover=""
          style={{
            backgroundColor:
              'color-mix(in srgb, var(--theme-ink) 5%, color-mix(in srgb, var(--theme-canvas) 60%, var(--theme-paper)))',
            borderTopLeftRadius: '8px',
            borderTopRightRadius: '8px',
          }}
          className="absolute inset-x-0 top-0.5 bottom-0 rounded-t-md opacity-0 transition-opacity group-hover:opacity-100"
        />
      ) : null}
      <div
        role="tab"
        aria-selected={isActive}
        tabIndex={isActive ? 0 : -1}
        data-panel-tab={panel.id}
        ref={chipRef}
        /* The pinned view is neither a drag source nor a drop target: it leads
           the strip by construction, so letting a drag land in front of it
           would promise a position the store puts back. */
        draggable={reorderable && closable ? true : undefined}
        onDragStart={(event) => {
          if (!reorderable || !closable) return;
          onDragStart(event);
        }}
        onDragOver={(event) => {
          if (!reorderable || !closable) return;
          onDragOver(event);
        }}
        onDrop={(event) => {
          if (!reorderable) return;
          onDrop(event);
        }}
        onDragEnd={() => {
          if (!reorderable) return;
          onDragEnd();
        }}
        style={
          isActive && connected
            ? {
                borderTopLeftRadius: '8px',
                borderTopRightRadius: '8px',
              }
            : undefined
        }
        className={`relative flex max-w-[170px] flex-none items-center transition-colors ${
          closable ? 'min-w-[80px]' : 'min-w-0'
        } ${
          connected ? 'h-full' : 'h-9'
        } ${
          isActive
            ? connected
              ? 'rounded-t-md border-x border-t border-ink/20 bg-paper text-ink'
              : 'rounded-md bg-ink/[0.08] text-ink'
            : connected
              ? 'text-ink/60 hover:text-ink'
              : 'rounded-md text-ink/60 hover:bg-ink/5 hover:text-ink'
        } ${reorderable && closable ? 'cursor-grab active:cursor-grabbing' : ''} ${
          dragging ? 'opacity-40' : ''
        }`}
      >
        <button
          type="button"
          tabIndex={-1}
          onClick={onSelect}
          title={panel.title}
          aria-label={panel.title}
          className={`flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 py-1 pl-2 text-left ${
            closable ? (layout === 'mobile' ? 'pr-8' : 'pr-6') : 'pr-2'
          }`}
        >
          <PanelMark
            className="inline-flex flex-none"
            panelId={panel.id}
            builtin={panel.builtin}
            icon={panel.builtin ? panel.icon : undefined}
            name={panel.builtin ? panel.label : panel.name}
            {...(panel.iconUrl ? { iconUrl: panel.iconUrl } : {})}
            {...(panel.color ? { color: panel.color } : {})}
            size={PANEL_MARK_SIZE}
          />
          <span className="truncate text-[11px] font-medium">{label}</span>
        </button>
        {closable ? (
          <button
            type="button"
            tabIndex={-1}
            onClick={onClose}
            title={`Tutup ${label}`}
            aria-label={`Tutup tab ${label}`}
            /* Always visible, on every chip. A close control revealed only on
               hover is a control that does not exist on a touch screen and
               cannot be found by a reader scanning the strip; it also made the
               ACTIVE chip look like the only closable one. The tint still dims
               a background tab so the strip reads in one pass. */
            className={`absolute flex cursor-pointer items-center justify-center rounded transition-colors hover:bg-ink/10 hover:text-ink ${
              connected
                ? `top-1/2 -translate-y-1/2 ${layout === 'mobile' ? 'right-0.5 h-7 w-7' : 'right-1 h-5 w-5'}`
                : 'top-0.5 right-0.5 h-7 w-7'
            } ${isActive ? 'text-ink/45' : 'text-ink/30'}`}
          >
            <X size={11} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
