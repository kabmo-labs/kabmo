/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One picker for model AND thinking level.
 *
 * The level used to be a second dropdown in the composer's toolbar; it is now
 * the strip inside the model picker and a badge on its trigger. These cases pin
 * both ends of that merge: the strip reports the pick, and an empty ladder draws
 * no control at all rather than an inert one.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ModelDropdown } from '@/client/components/workspace/model-dropdown/index';
import { ModelThinkingLevels } from '@/client/components/workspace/model-dropdown/ThinkingLevels';
import type { AIModelOption } from '@/shared/types';
import { invalidateModelsCache } from '@/shared/lib/models/client';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { restoreRealtime, silenceRealtime } from '@/test-support/silent-socket';

const MODEL: AIModelOption = {
  id: 'deepseek-v4-1-flash',
  name: 'Deepseek-V4-1-Flash',
  provider: 'kenari',
};

let container: HTMLElement;

beforeEach(() => {
  installDomGlobals(new Window());
  invalidateModelsCache();
  silenceRealtime();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreRealtime();
  restoreDomGlobals();
});

afterAll(() => restoreDomGlobals());

describe('ModelThinkingLevels', () => {
  test('marks the level in force and reports a new one', () => {
    const picks: string[] = [];
    act(() => {
      render(
        h(ModelThinkingLevels, { levels: ['off', 'low', 'high'], current: 'low', onSelect: (level) => picks.push(level) }),
        container,
      );
    });

    const buttons = [...container.querySelectorAll('button')];
    expect(buttons.find((button) => button.textContent === 'low')?.getAttribute('aria-pressed')).toBe('true');
    expect(buttons.find((button) => button.textContent === 'high')?.getAttribute('aria-pressed')).toBe('false');

    act(() => {
      buttons.find((button) => button.textContent === 'high')?.click();
    });
    expect(picks).toEqual(['high']);
  });

  test('draws nothing when the model exposes no ladder', () => {
    act(() => {
      render(h(ModelThinkingLevels, { levels: [], current: 'auto', onSelect: () => {} }), container);
    });
    expect(container.querySelector('[role="group"]')).toBeNull();
  });
});

describe('thinking strip inside the model picker', () => {
  test('opens with the picker and reports the level the reader clicked', () => {
    const picks: string[] = [];
    act(() => {
      render(
        h(ModelDropdown, {
          selectedModel: MODEL,
          thinkingLevels: ['off', 'low', 'high'],
          currentThinking: 'low',
          onSelectThinking: (level: string) => picks.push(level),
          isMobile: false,
        }),
        container,
      );
    });

    const trigger = container.querySelector('button[title]') as HTMLButtonElement | null;
    if (!trigger) throw new Error('model trigger not found');
    act(() => {
      trigger.click();
    });

    const high = [...container.querySelectorAll('button')].find((button) => button.textContent === 'high');
    expect(high).toBeDefined();
    act(() => {
      high?.click();
    });
    expect(picks).toEqual(['high']);
  });
});
