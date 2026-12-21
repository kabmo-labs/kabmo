/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The model picker's row windowing: which rows of each section the viewport can
 * show, and the scroll-follow that keeps a keyboard-focused row on screen.
 *
 * The picker mounts only the rows the viewport can show. The geometry comes
 * from `picker-list.ts`; this hook is the DOM half — it measures the real row
 * and header heights once, observes the scroller's height, and re-windows on
 * scroll only when the mounted range actually changes.
 */

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact/compat';
import {
  DEFAULT_PICKER_ROW_METRICS,
  layoutPickerSections,
  pickerRowWindows,
  type PickerLayout,
  type PickerRowMetrics,
  type PickerRowWindow,
} from '@/shared/lib/models/picker-list';
import type { PickerSection } from '@/client/components/workspace/model-dropdown/groups';

export interface PickerListWindow {
  layout: PickerLayout;
  metrics: PickerRowMetrics;
  windows: Record<string, PickerRowWindow>;
  /** Re-read scrollTop/clientHeight and update the mounted range if it moved. */
  sync: () => void;
}

/** The row id's section and model key (`section::provider:id`). */
function splitRowId(rowId: string): { section: string; key: string } | null {
  const at = rowId.indexOf('::');
  if (at <= 0) return null;
  return { section: rowId.slice(0, at), key: rowId.slice(at + 2) };
}

function sameWindows(a: Record<string, PickerRowWindow>, b: Record<string, PickerRowWindow>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  for (const key of keys) {
    const left = a[key];
    const right = b[key];
    if (!right || left.start !== right.start || left.end !== right.end) return false;
  }
  return true;
}

/**
 * @param scrollerRef the scrolling list box.
 * @param sections every section in render order, collapsed ones included.
 * @param collapsedSections the picker's fold map.
 * @param focusedRowId the keyboard-focused row's id, or null.
 */
export function useListWindow(
  scrollerRef: RefObject<HTMLElement | null>,
  sections: readonly PickerSection[],
  collapsedSections: Record<string, boolean>,
  focusedRowId: string | null,
): PickerListWindow {
  const [metrics, setMetrics] = useState<PickerRowMetrics>(DEFAULT_PICKER_ROW_METRICS);
  const layout = useMemo(
    () =>
      layoutPickerSections(
        sections.map((section) => ({
          id: section.id,
          rowCount: section.models.length,
          collapsed: !!collapsedSections[section.id],
        })),
        metrics,
      ),
    [sections, collapsedSections, metrics],
  );
  // A scroller with no layout engine (happy-dom) reports 0 for clientHeight.
  // Treat that as "not measured yet" and mount a screenful, so the list is
  // still complete enough to read and pick in a test or before first paint.
  const UNMEASURED_VIEWPORT = 900;
  const [windows, setWindows] = useState<Record<string, PickerRowWindow>>(() =>
    pickerRowWindows(layout, 0, UNMEASURED_VIEWPORT, metrics),
  );
  const windowsRef = useRef(windows);
  windowsRef.current = windows;

  const sync = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const viewport = scroller.clientHeight > 0 ? scroller.clientHeight : UNMEASURED_VIEWPORT;
    const next = pickerRowWindows(layout, scroller.scrollTop, viewport, metrics);
    if (sameWindows(windowsRef.current, next)) return;
    windowsRef.current = next;
    setWindows(next);
  }, [layout, metrics, scrollerRef]);

  // Measure the real row/header boxes so a font or zoom change is followed
  // instead of frozen into the defaults. happy-dom reports 0 for every box;
  // a zero measurement leaves the defaults in place.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const row = scroller.querySelector<HTMLElement>('[data-picker-row]');
    const header = scroller.querySelector<HTMLElement>('button.sticky');
    const nextRow = row?.offsetHeight ?? 0;
    const nextHeader = header?.offsetHeight ?? 0;
    setMetrics((current) => {
      const next = {
        ...current,
        ...(nextRow > 0 ? { row: nextRow } : {}),
        ...(nextHeader > 0 ? { header: nextHeader } : {}),
      };
      return next.row === current.row && next.header === current.header ? current : next;
    });
  }, [scrollerRef, windows, sections]);

  // A new layout (search, fold, catalog) re-windows from the scroller's own
  // position, which the browser has already clamped if the content shrank.
  useLayoutEffect(() => {
    sync();
  }, [sync]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => sync());
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scrollerRef, sync]);

  // Keyboard navigation must bring its row into the mounted window before the
  // specs card can anchor to it and the highlight can be seen.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !focusedRowId) return;
    const parsed = splitRowId(focusedRowId);
    if (!parsed) return;
    const box = layout.sections.find((section) => section.id === parsed.section);
    if (!box || box.collapsed) return;
    const section = sections.find((entry) => entry.id === parsed.section);
    if (!section) return;
    const index = section.models.findIndex((model) => `${model.provider}:${model.id}` === parsed.key);
    if (index < 0) return;
    const viewport = scroller.clientHeight;
    if (viewport <= 0) return;
    const slot = metrics.row + metrics.rowGap;
    const rowTop = box.top + box.headerHeight + index * slot + metrics.rowGap;
    const rowBottom = rowTop + metrics.row;
    if (rowTop < scroller.scrollTop) scroller.scrollTop = rowTop;
    else if (rowBottom > scroller.scrollTop + viewport) scroller.scrollTop = rowBottom - viewport;
    sync();
  }, [focusedRowId, layout, sections, metrics, scrollerRef, sync]);

  return { layout, metrics, windows, sync };
}
