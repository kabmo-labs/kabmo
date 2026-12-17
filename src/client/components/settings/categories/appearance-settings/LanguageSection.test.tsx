/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import { LanguageSection } from '@/client/components/settings/categories/appearance-settings/LanguageSection';
import { DEFAULT_SETTINGS } from '@/shared/lib/settings/defaults';
import type { SettingsState } from '@/shared/types';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement | null = null;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = null;
});

afterAll(() => {
  restoreDomGlobals();
});

describe('language section', () => {
  test('opens the picker and writes the chosen locale', async () => {
    const updates: Partial<SettingsState>[] = [];
    container = document.body.appendChild(document.createElement('div'));
    act(() => {
      render(
        h(LanguageSection, {
          settings: { ...DEFAULT_SETTINGS, uiLocale: 'en' },
          onUpdate: (updater) => {
            const next = typeof updater === 'function'
              ? updater({ ...DEFAULT_SETTINGS, uiLocale: 'en' })
              : updater;
            updates.push(next);
          },
        }),
        container as HTMLElement,
      );
    });

    const trigger = container.querySelector('[role="combobox"]') as HTMLButtonElement | null;
    expect(trigger?.textContent).toContain('English');
    await act(async () => {
      trigger?.dispatchEvent(
        new (window as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('click', { bubbles: true }),
      );
      await Promise.resolve();
    });

    const option = [...document.querySelectorAll('[role="option"]')].find((node) =>
      node.textContent?.includes('Bahasa Indonesia'),
    ) as HTMLButtonElement | undefined;
    expect(option).toBeDefined();
    await act(async () => {
      option?.dispatchEvent(
        new (window as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('click', { bubbles: true }),
      );
      await Promise.resolve();
    });

    expect(updates).toEqual([{ uiLocale: 'id' }]);
  });
});
