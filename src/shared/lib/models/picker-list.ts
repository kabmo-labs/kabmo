/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The model picker's list geometry, away from the DOM.
 *
 * The picker used to mount every model row of the catalog at once. On the
 * developer's own registry (501 models across 9 providers) opening it created
 * ~17,500 DOM nodes and a 330ms long task — the click sat there before the
 * panel painted. The panel now mounts only the rows the viewport can show,
 * sized by the same exact offsets the search panel uses.
 *
 * Gaps live in the slot arithmetic, not in `space-y-*`: a windowed list has a
 * different set of siblings on every scroll, and a CSS margin between siblings
 * only applies to the siblings that exist. Each row's slot is its own height
 * plus the gap above it, so the section's total height is the same whether one
 * row or all of them are mounted.
 */

/** Measured content heights of the picker's two row kinds, in px. */
export interface PickerRowMetrics {
  /** The sticky section header button. */
  header: number;
  /** One model row. */
  row: number;
  /** Gap above every row (between the header and the first, and between rows). */
  rowGap: number;
  /** Gap between two sections. */
  sectionGap: number;
}

/**
 * Defaults measured in Chromium at 1440x900 on the shipped stylesheet: a row
 * is 33px (`py-1.5` + 18px plate), a header 29px (`py-1` + 18px plate), the
 * gaps 2px and 8px. They are only the FIRST frame's numbers — the panel
 * measures the real boxes in a layout effect and re-lays out when a font or
 * zoom change moves them.
 */
export const DEFAULT_PICKER_ROW_METRICS: PickerRowMetrics = {
  header: 29,
  row: 33,
  rowGap: 2,
  sectionGap: 8,
};

/** One section as the layout needs it. */
export interface PickerLayoutSection {
  id: string;
  rowCount: number;
  collapsed: boolean;
}

/** Where a section sits in the scroller's content box. */
export interface PickerSectionBox {
  id: string;
  top: number;
  height: number;
  headerHeight: number;
  rowCount: number;
  collapsed: boolean;
}

export interface PickerLayout {
  sections: PickerSectionBox[];
  total: number;
}

/** Top offset and height of every section, in render order. */
export function layoutPickerSections(
  sections: readonly PickerLayoutSection[],
  metrics: PickerRowMetrics,
): PickerLayout {
  const slot = metrics.row + metrics.rowGap;
  const boxes: PickerSectionBox[] = [];
  let cursor = 0;
  let rendered = 0;
  for (const section of sections) {
    // A section with no rows renders nothing (its component returns null), so
    // it must not reserve a header or a gap in the geometry either.
    if (section.rowCount === 0) continue;
    if (rendered > 0) cursor += metrics.sectionGap;
    rendered += 1;
    const top = cursor;
    const height = section.collapsed ? metrics.header : metrics.header + section.rowCount * slot;
    boxes.push({
      id: section.id,
      top,
      height,
      headerHeight: metrics.header,
      rowCount: section.rowCount,
      collapsed: section.collapsed,
    });
    cursor += height;
  }
  return { sections: boxes, total: cursor };
}

/** Half-open row index range to mount for one section. */
export interface PickerRowWindow {
  start: number;
  end: number;
}

/**
 * The rows to mount per section for a viewport.
 *
 * `overscan` extends the range above and below so a fast flick does not
 * outrun the mount and show a blank band. Collapsed sections mount nothing;
 * sections outside the window mount nothing while their header stays mounted
 * (it is cheap, and its containing block is what keeps `sticky` pinning the
 * heading across the whole section).
 */
export function pickerRowWindows(
  layout: PickerLayout,
  scrollTop: number,
  viewport: number,
  metrics: PickerRowMetrics,
  overscan = 240,
): Record<string, PickerRowWindow> {
  const from = Math.max(0, scrollTop) - overscan;
  const to = Math.max(0, scrollTop) + Math.max(0, viewport) + overscan;
  const slot = metrics.row + metrics.rowGap;
  const windows: Record<string, PickerRowWindow> = {};
  for (const box of layout.sections) {
    if (box.collapsed || box.rowCount === 0) {
      windows[box.id] = { start: 0, end: 0 };
      continue;
    }
    const rowsTop = box.top + box.headerHeight + metrics.rowGap;
    const rawStart = Math.floor((from - rowsTop) / slot);
    const rawEnd = Math.ceil((to - rowsTop) / slot);
    const start = Math.min(box.rowCount, Math.max(0, rawStart));
    const end = Math.min(box.rowCount, Math.max(start, rawEnd));
    windows[box.id] = { start, end };
  }
  return windows;
}
