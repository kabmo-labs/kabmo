/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The model picker mounts only a window of its rows.
 *
 * Measured before: on the developer's registry (501 models across 9 providers)
 * opening the picker created ~17,500 DOM nodes and a 330ms long task. The
 * windowed list keeps the scrollbar's total height and every row's slot, and
 * these cases pin that a large catalog does not mount every row while a small
 * one still renders completely.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ModelDropdownPanel } from '@/client/components/workspace/model-dropdown/Panel';
import { buildPickerGroups } from '@/client/components/workspace/model-dropdown/groups';
import { DEFAULT_PICKER_ROW_METRICS } from '@/shared/lib/models/picker-list';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { AIModelOption } from '@/shared/types';

class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

let container: HTMLElement;

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  (globalThis as unknown as Record<string, unknown>).ResizeObserver ??= NoopResizeObserver;
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
});

function makeModels(count: number): AIModelOption[] {
  const providers = Array.from({ length: 9 }, (_, i) => `provider${i}`);
  return Array.from({ length: count }, (_, i) => ({
    id: `model-${i}`,
    name: `Model ${i}`,
    provider: providers[i % providers.length]!,
    contextWindow: 128000,
  })) as AIModelOption[];
}

function mount(models: AIModelOption[]): void {
  const groups = buildPickerGroups(models, '', {}, [], []);
  act(() => {
    render(
      h(ModelDropdownPanel, {
        search: '',
        onSearchChange: () => {},
        onAddProvider: () => {},
        isLoading: false,
        filteredModels: groups.filtered,
        sections: groups.sections,
        ambiguousNames: groups.ambiguousNames,
        collapsedSections: {},
        onToggleCollapse: () => {},
        selectedModelKey: '',
        modelIndex: groups.index,
        focusedIndex: -1,
        hoveredRow: null,
        onSelect: () => {},
        onToggleFavorite: () => {},
        onCycleThinking: () => {},
        onHoverItem: () => {},
        onMouseLeave: () => {},
        onClose: () => {},
      }),
      container,
    );
  });
}

describe('windowed model picker list', () => {
  test('a large catalog mounts a screenful of rows, not every row', () => {
    mount(makeModels(501));

    const mounted = container.querySelectorAll('[data-picker-row]').length;
    // happy-dom reports a 0 viewport, so the hook falls back to one screenful.
    expect(mounted).toBeGreaterThan(0);
    expect(mounted).toBeLessThan(100);
  });

  test('the spacers keep the section height equal to the full list', () => {
    const models = makeModels(60);
    mount(models);
    const groups = buildPickerGroups(models, '', {}, [], []);
    const section = groups.sections.find((entry) => entry.models.length > 0)!;

    const scroller = container.querySelector('.scrollbar-overlay-container') as HTMLElement;
    const sectionNode = Array.from(scroller.children).find(
      (node) => (node.textContent ?? '').includes(section.models[0]!.name),
    ) as HTMLElement | undefined;
    expect(sectionNode).toBeDefined();

    const slot = DEFAULT_PICKER_ROW_METRICS.row + DEFAULT_PICKER_ROW_METRICS.rowGap;
    const spacers = Array.from(sectionNode!.children).filter(
      (node) => node.getAttribute('aria-hidden') === 'true' && node.getAttribute('style')?.includes('height'),
    ) as HTMLElement[];
    const spacerTotal = spacers.reduce((sum, node) => sum + parseInt(node.style.height, 10), 0);
    const mountedRows = sectionNode!.querySelectorAll('[data-picker-row]').length;
    // Every row's slot — mounted or replaced by a spacer — equals the full section.
    expect(spacerTotal + mountedRows * slot).toBe(section.models.length * slot);
  });

  test('a small catalog renders every row', () => {
    mount(makeModels(5));

    expect(container.querySelectorAll('[data-picker-row]')).toHaveLength(5);
  });
});
