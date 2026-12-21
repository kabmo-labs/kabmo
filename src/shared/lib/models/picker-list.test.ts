/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The model picker's list geometry.
 *
 * The picker mounts only the rows the viewport can show. A wrong offset or a
 * wrong slot height makes the scrollbar jump or a scrolled row land under the
 * wrong heading — the same failure class `search-list.test.ts` pins for the
 * search panel. These cases pin the layout's exact arithmetic and the window's
 * edges.
 */

import { describe, expect, test } from 'bun:test';
import {
  layoutPickerSections,
  pickerRowWindows,
  type PickerLayoutSection,
  type PickerRowMetrics,
} from '@/shared/lib/models/picker-list';

const metrics: PickerRowMetrics = { header: 29, row: 33, rowGap: 2, sectionGap: 8 };
const SLOT = metrics.row + metrics.rowGap; // 35

function section(id: string, rowCount: number, collapsed = false): PickerLayoutSection {
  return { id, rowCount, collapsed };
}

describe('layoutPickerSections', () => {
  test('sections stack header + rows, with one gap between sections', () => {
    const layout = layoutPickerSections([section('A', 2), section('B', 1)], metrics);

    expect(layout.sections.map((box) => [box.id, box.top, box.height])).toEqual([
      ['A', 0, metrics.header + 2 * SLOT],
      ['B', metrics.header + 2 * SLOT + metrics.sectionGap, metrics.header + SLOT],
    ]);
    expect(layout.total).toBe(metrics.header + 2 * SLOT + metrics.sectionGap + metrics.header + SLOT);
  });

  test('a collapsed section keeps its header and reserves no rows', () => {
    const layout = layoutPickerSections([section('A', 5, true), section('B', 2)], metrics);

    expect(layout.sections[0]).toMatchObject({ height: metrics.header, collapsed: true });
    expect(layout.sections[1]?.top).toBe(metrics.header + metrics.sectionGap);
  });

  test('an empty section reserves nothing at all', () => {
    // The section component returns null for zero rows, so a header or a gap
    // reserved here would push every later row off its real position.
    const layout = layoutPickerSections([section('EMPTY', 0), section('A', 1)], metrics);

    expect(layout.sections.map((box) => box.id)).toEqual(['A']);
    expect(layout.sections[0]?.top).toBe(0);
    expect(layout.total).toBe(metrics.header + SLOT);
  });
});

describe('pickerRowWindows', () => {
  const layout = layoutPickerSections([section('A', 100), section('B', 100), section('C', 4, true)], metrics);

  test('the first screen mounts only the rows it can show', () => {
    const windows = pickerRowWindows(layout, 0, 288, metrics, 0);

    // A's rows start 2px below its 29px header (31). A 288px viewport reaches
    // 288: rows 0..6 end at 31+7*35=276, row 7 (276..309) is partially visible,
    // row 8 (311..) is not — so 8 rows mount.
    expect(windows.A).toEqual({ start: 0, end: 8 });
    // B starts at 29+3500+8 = 3537 — far below the window.
    expect(windows.B).toEqual({ start: 0, end: 0 });
  });

  test('scrolling into the middle of a section mounts the rows around it', () => {
    // A's rows start at 31. Row 39 starts at 31 + 39*35 = 1396 (partially
    // visible at scrollTop 1400); row 47 ends at 31 + 48*35 = 1711, past the
    // 1688 bottom edge.
    const windows = pickerRowWindows(layout, 1400, 288, metrics, 0);

    expect(windows.A).toEqual({ start: 39, end: 48 });
  });

  test('overscan extends the window above and below', () => {
    const without = pickerRowWindows(layout, 1400, 288, metrics, 0);
    const withOverscan = pickerRowWindows(layout, 1400, 288, metrics, 240);

    expect(withOverscan.A!.start).toBeLessThan(without.A!.start);
    expect(withOverscan.A!.end).toBeGreaterThan(without.A!.end);
  });

  test('a collapsed section never mounts rows', () => {
    const windows = pickerRowWindows(layout, 0, 4000, metrics, 0);
    expect(windows.C).toEqual({ start: 0, end: 0 });
  });

  test('scrolling to the end clamps the range to the section length', () => {
    const windows = pickerRowWindows(layout, layout.total, 288, metrics, 0);
    expect(windows.B).toEqual({ start: 100, end: 100 });
    expect(windows.A).toEqual({ start: 100, end: 100 });
  });

  test('a negative scroll offset (rubber-band) starts from the first row', () => {
    // to = 0 + 100; rows start at 31; row 1 ends at 31 + 2*35 = 101 > 100.
    const windows = pickerRowWindows(layout, -500, 100, metrics, 0);
    expect(windows.A).toEqual({ start: 0, end: 2 });
  });
});
