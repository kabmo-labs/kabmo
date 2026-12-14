/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The model list's geometry on a narrow provider pane.
 *
 * A flex row put the price badge and the action icons beside the name, so on a
 * phone the right cluster won the width and the model name was squeezed to
 * nothing. The list is now a grid, and every model puts its name in its own
 * grid row above a horizontally scrollable facts strip. These assertions pin
 * the structure that keeps that from regressing; happy-dom has no layout to
 * measure.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ProviderModelsList } from '@/client/components/settings/categories/provider-settings/ModelsList';
import type { ProviderModel } from '@/shared/types';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;

const LONG_NAME = 'DeepSeek V4 Flash Vision Exp';

function model(overrides: Partial<ProviderModel> = {}): ProviderModel {
  return {
    id: 'ds-v4-flash-vision-exp',
    name: LONG_NAME,
    contextWindow: '1M ctx · 384K out',
    hasTools: true,
    hasVision: true,
    isVisible: true,
    priceInput: 0.14,
    priceOutput: 0.28,
    ...overrides,
  };
}

function mount(models: ProviderModel[], emptyReason?: string): void {
  act(() => {
    render(
      h(ProviderModelsList, {
        models,
        ...(emptyReason ? { emptyReason } : {}),
        onToggleModelVisibility: () => {},
        onHideAll: () => {},
        onShowAll: () => {},
        onRefreshModels: async () => {},
        onAddModel: () => {},
        isFetchingModels: false,
        onOpenModelConfig: () => {},
        onOpenModelCapabilities: () => {},
      }),
      container,
    );
  });
}

beforeEach(() => {
  installDomGlobals(new Window());
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
});

describe('provider models grid', () => {
  test('keeps the model name, price row and action row separate', () => {
    mount([model()]);

    // The container query belongs to the panel width, not the window: the
    // provider detail pane can be narrow inside a wide two-pane modal too.
    expect(container.firstElementChild?.className).toContain('@container');

    const name = [...container.querySelectorAll('span')].find(
      (span) => span.textContent === LONG_NAME,
    ) as HTMLElement | undefined;
    expect(name).toBeDefined();
    expect(name!.className).toContain('break-words');
    expect(name!.className).not.toContain('truncate');

    const card = name!.closest('.rounded-lg') as HTMLElement;
    const inner = card.firstElementChild as HTMLElement;
    expect(inner.className).toContain('grid');
    expect(inner.children).toHaveLength(3);

    const [nameRow, facts, actions] = [...inner.children] as HTMLElement[];
    expect(nameRow.contains(name!)).toBe(true);
    expect(facts.contains(name!)).toBe(false);
    expect(actions.contains(name!)).toBe(false);

    // Price and context wrap in their own row, so the action icons cannot
    // scroll the price out of view.
    expect(facts.textContent).toContain('$0.14 / $0.28');
    expect(facts.textContent).toContain('1M ctx · 384K out');
    expect(facts.querySelectorAll('button')).toHaveLength(0);
    expect(facts.className).toContain('flex-wrap');

    const actionButtons = actions.querySelectorAll('button');
    expect(actionButtons).toHaveLength(3);
    expect(actions.textContent).not.toContain('$0.14 / $0.28');
    // The icon row scrolls on its own when the card is too narrow.
    expect(actions.className).toContain('min-w-0');
    expect(actions.className).toContain('grid-flow-col');
    expect(actions.className).toContain('auto-cols-max');
    expect(actions.className).toContain('overflow-x-auto');

    const list = card.parentElement as HTMLElement;
    expect(list.className).toContain('grid');
    expect(list.className).toContain('@[620px]:grid-cols-2');
  });

  test('the empty state spans the whole grid', () => {
    mount([], 'No models registered for this provider yet.');

    const empty = [...container.querySelectorAll('div')].find(
      (div) => div.className.includes('py-8') &&
        div.textContent === 'No models registered for this provider yet.',
    ) as HTMLElement | undefined;
    expect(empty).toBeDefined();
    expect(empty!.className).toContain('col-span-full');
  });
});
