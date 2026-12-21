/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The model picker's scrolling list, windowed.
 *
 * Only the rows the viewport can show are mounted. The section headers stay
 * mounted (one button each) because `sticky` pins them to the scroller's top
 * across the whole section, and the spacers above and below the mounted rows
 * keep each section's height — and the scrollbar — equal to the full list.
 *
 * Why windowed: on the developer's registry (501 models across 9 providers)
 * mounting every row created ~17,500 DOM nodes and a 330ms long task on open.
 */

import type { TargetedMouseEvent } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { AIModelOption } from '@/shared/types';
import { ModelDropdownSection } from '@/client/components/workspace/model-dropdown/Section';
import { useListWindow } from '@/client/components/workspace/model-dropdown/use-list-window';
import type { PickerSection } from '@/client/components/workspace/model-dropdown/groups';

interface ModelDropdownListProps {
  sections: PickerSection[];
  collapsedSections: Record<string, boolean>;
  onToggleCollapse: (section: string) => void;
  selectedModelKey: string;
  /** Row id (`section::provider:id`) → index in the keyboard-navigation flat list. */
  modelIndex: Record<string, number>;
  ambiguousNames: ReadonlySet<string>;
  focusedIndex: number;
  /** Keyboard-focused row id, so the window follows arrow keys. */
  focusedRowId: string | null;
  onSelect: (model: AIModelOption) => void;
  onToggleFavorite: (model: AIModelOption, e: TargetedMouseEvent<HTMLElement>) => void;
  onCycleThinking: (model: AIModelOption, e: TargetedMouseEvent<HTMLElement>) => void;
  onHoverItem: (index: number) => void;
  onMouseLeave: () => void;
  /** Runs on every scroll (the specs card tracks the row it describes). */
  onScroll?: () => void;
  harnessOfModel?: string;
}

export function ModelDropdownList({
  sections,
  collapsedSections,
  onToggleCollapse,
  selectedModelKey,
  modelIndex,
  ambiguousNames,
  focusedIndex,
  focusedRowId,
  onSelect,
  onToggleFavorite,
  onCycleThinking,
  onHoverItem,
  onMouseLeave,
  onScroll,
  harnessOfModel,
}: ModelDropdownListProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { metrics, windows, sync } = useListWindow(scrollerRef, sections, collapsedSections, focusedRowId);

  // A row the keyboard focused may only just have entered the mounted window;
  // the specs card anchors to the DOM row, so it has to re-align after the
  // window changes, not only after the focus itself does.
  useLayoutEffect(() => {
    onScroll?.();
  }, [windows, onScroll]);

  return (
    <div
      ref={scrollerRef}
      // Deliberately no top padding: Chrome's sticky view rectangle is the
      // scrollport's CONTENT box, so a `sticky top-0` heading inside a padded
      // list pins below the padding and leaves that strip showing rows sliding
      // above it (measured: a `p-1.5` list pinned its heading 6px down and
      // `elementFromPoint` at 2px returned a row). The first heading sits flush
      // instead.
      className="flex-1 min-h-0 scrollbar-overlay-container px-1.5 pb-1.5 space-y-2"
      onMouseLeave={onMouseLeave}
      onScroll={() => {
        // The row under a resting pointer moves when the list scrolls; the
        // card follows it instead of staying where the hover started.
        onScroll?.();
        sync();
      }}
    >
      {sections.map((section) => (
        <ModelDropdownSection
          key={section.id}
          id={section.id}
          title={section.title}
          iconType={section.iconType}
          models={section.models}
          isCollapsed={!!collapsedSections[section.id]}
          onToggleCollapse={onToggleCollapse}
          selectedModelKey={selectedModelKey}
          modelIndex={modelIndex}
          ambiguousNames={ambiguousNames}
          focusedIndex={focusedIndex}
          onSelect={onSelect}
          onToggleFavorite={onToggleFavorite}
          onCycleThinking={onCycleThinking}
          onHoverItem={onHoverItem}
          harnessOfModel={harnessOfModel}
          rowWindow={windows[section.id]}
          rowMetrics={metrics}
        />
      ))}
    </div>
  );
}
