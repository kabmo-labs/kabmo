/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import type { ThemePalette } from '@kabmo-labs/kabmo-app-contracts/theme';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { DEFAULT_SETTINGS } from '@/shared/lib/settings/defaults';
import type { SettingsState } from '@/shared/types';
import { CustomThemeSection } from '@/client/components/settings/categories/appearance-settings/CustomThemeSection';

const CUSTOM: ThemePalette = {
  id: 'custom-ui-test',
  name: 'UI test',
  family: 'custom',
  variant: 'dark',
  canvas: '#101418',
  paper: '#14181e',
  ink: '#e6e8eb',
  error: '#ff6b6b',
  success: '#4ade80',
  info: '#60a5fa',
  warning: '#fbbf24',
  meta: '#a78bfa',
};

let container: HTMLElement;
let patches: Partial<SettingsState>[] = [];

function settingsWith(customThemes: ThemePalette[], theme: SettingsState['theme'] = 'paper'): SettingsState {
  return { ...DEFAULT_SETTINGS, theme, customThemes };
}

function button(label: string): HTMLButtonElement {
  const match = [...container.querySelectorAll('button')].find(
    (element) => element.textContent?.trim() === label,
  );
  if (!match) throw new Error(`button not found: ${label}`);
  return match as HTMLButtonElement;
}

function ariaButton(label: string): HTMLButtonElement {
  const match = container.querySelector(`button[aria-label="${label}"]`);
  if (!match) throw new Error(`button not found: ${label}`);
  return match as HTMLButtonElement;
}

async function mount(settings: SettingsState): Promise<void> {
  patches = [];
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(
      h(CustomThemeSection, {
        settings,
        onUpdate: (updater) => {
          const patch = typeof updater === 'function' ? updater(settings) : updater;
          patches.push(patch);
        },
      }),
      container,
    );
  });
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
  }
});

afterAll(() => {
  restoreDomGlobals();
});

describe('CustomThemeSection', () => {
  test('creates a palette and selects it in one update', async () => {
    await mount(settingsWith([]));
    await act(async () => button('New theme').click());
    await act(async () => button('Create theme').click());

    expect(patches.length).toBe(1);
    const patch = patches[0];
    expect(patch.customThemes?.length).toBe(1);
    const created = patch.customThemes![0];
    expect(created.id.startsWith('custom-')).toBe(true);
    expect(created.family).toBe('custom');
    expect(patch.theme).toBe(created.id as SettingsState['theme']);
  });

  test('the preview follows a colour while it is being typed', async () => {
    await mount(settingsWith([]));
    await act(async () => button('New theme').click());

    const preview = container.querySelector('[aria-label="Theme preview"]') as HTMLElement;
    const canvas = container.querySelector('input[aria-label="Canvas hex"]') as HTMLInputElement;
    expect(preview).not.toBeNull();
    expect(canvas).not.toBeNull();

    await act(async () => {
      canvas.value = '#123456';
      canvas.dispatchEvent(new (globalThis.window as unknown as { Event: typeof Event }).Event('input', { bubbles: true }));
    });

    expect(preview.style.backgroundColor.toLowerCase()).toContain('123456');
  });

  test('editing an inactive palette does not steal the selection', async () => {
    await mount(settingsWith([CUSTOM], 'paper'));
    await act(async () => ariaButton('Edit UI test').click());
    await act(async () => button('Save theme').click());

    expect(patches.length).toBe(1);
    expect(patches[0].customThemes?.[0].id).toBe(CUSTOM.id);
    expect(patches[0].theme).toBe('paper');
  });

  test('deleting the active palette falls back to the shipped default', async () => {
    await mount(settingsWith([CUSTOM], CUSTOM.id as SettingsState['theme']));
    await act(async () => ariaButton('Delete UI test').click());
    await act(async () => button('Delete').click());

    expect(patches.length).toBe(1);
    expect(patches[0].customThemes).toEqual([]);
    expect(patches[0].theme).toBe('paper');
  });
});
