/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Session sidebar section carries a COUNT as well as the two style cards.
 * The count must survive as a number — a cleared field must not write `0`
 * (which would draw an empty workspace) — and must be clamped to the range the
 * sidebar can actually draw.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import { SidebarStyleSection } from '@/client/components/settings/categories/appearance-settings/SidebarStyleSection';
import { DEFAULT_SETTINGS } from '@/shared/lib/settings/defaults';
import type { SettingsState } from '@/shared/types';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement | null = null;
let lastUpdate: Partial<SettingsState> | null = null;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = null;
  lastUpdate = null;
});

afterAll(() => {
  restoreDomGlobals();
});

function mount(limit = 10): HTMLInputElement {
  container = document.body.appendChild(document.createElement('div'));
  const onUpdate = (patch: Partial<SettingsState>) => {
    lastUpdate = patch;
  };
  act(() => {
    render(
      h(SidebarStyleSection, {
        settings: { ...DEFAULT_SETTINGS, sidebarSessionLimit: limit },
        onUpdate: onUpdate as (
          updater: Partial<SettingsState> | ((previous: SettingsState) => SettingsState),
        ) => void,
      }),
      container as HTMLElement,
    );
  });
  const input = container.querySelector('input[type="number"]');
  if (!input) throw new Error('session count input missing');
  return input as HTMLInputElement;
}

function type(input: HTMLInputElement, value: string) {
  input.value = value;
  act(() => {
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('sidebar session count', () => {
  test('renders the stored count and writes a valid number', () => {
    const input = mount(10);
    expect(input.value).toBe('10');

    type(input, '25');
    expect(lastUpdate).toEqual({ sidebarSessionLimit: 25 });
  });

  test('clamps a count below the floor and above the ceiling', () => {
    const input = mount(10);

    type(input, '0');
    expect(lastUpdate).toEqual({ sidebarSessionLimit: 1 });

    type(input, '999');
    expect(lastUpdate).toEqual({ sidebarSessionLimit: 100 });
  });

  test('an empty field writes nothing', () => {
    const input = mount(10);

    type(input, '');

    expect(lastUpdate).toBeNull();
  });
});
