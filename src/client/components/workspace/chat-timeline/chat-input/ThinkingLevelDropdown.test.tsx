/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The thinking chip's list.
 *
 * The panel is PORTALLED (`AnchoredMenu`): this chip sits in the composer's
 * bottom row beside the access control, and an `absolute left-0` panel there
 * ran past a phone's right edge — measured at 320px, the access panel ended at
 * 346. The test asserts the STRUCTURE (rows live in `document.body`, the panel
 * is `fixed`) because a row-only assertion would stay green with the overflow
 * restored.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { ThinkingLevelDropdown } from '@/client/components/workspace/chat-timeline/chat-input/ThinkingLevelDropdown';

const mounted: HTMLElement[] = [];

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  for (const host of mounted.splice(0)) {
    render(null, host);
    host.remove();
  }
});

afterAll(() => {
  restoreDomGlobals();
});

async function mount(node: h.JSX.Element): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    render(node, host);
  });
  mounted.push(host);
  return host;
}

describe('ThinkingLevelDropdown', () => {
  test('opens a portalled listbox of the model’s levels', async () => {
    const host = await mount(
      h(ThinkingLevelDropdown, {
        thinkingLevels: ['low', 'high'],
        currentThinking: 'low',
        onSelect: () => {},
      }),
    );

    await act(async () => {
      (host.querySelector('button') as HTMLButtonElement).click();
    });

    // Inside the row an absolute panel widened the scroll area; the portal keeps
    // the list out of that layout and lets `placeMenu` clamp it.
    expect(host.querySelector('[role="listbox"]')).toBeNull();
    const listbox = document.body.querySelector('[role="listbox"]');
    expect(listbox?.getAttribute('aria-label')).toBe('Thinking level');
    expect(listbox?.className).toContain('fixed');
    expect([...document.body.querySelectorAll('[role="option"]')].map((row) => row.textContent)).toEqual([
      'low',
      'high',
    ]);
  });

  test('picking a level reports it and closes the list', async () => {
    const picked: string[] = [];
    const host = await mount(
      h(ThinkingLevelDropdown, {
        thinkingLevels: ['low', 'high'],
        currentThinking: 'low',
        onSelect: (level) => picked.push(level),
      }),
    );

    await act(async () => {
      (host.querySelector('button') as HTMLButtonElement).click();
    });
    await act(async () => {
      (document.body.querySelectorAll('[role="option"]')[1] as HTMLButtonElement).click();
    });

    expect(picked).toEqual(['high']);
    expect(document.body.querySelector('[role="listbox"]')).toBeNull();
  });

  test('stays disabled when the model exposes no levels', async () => {
    const host = await mount(
      h(ThinkingLevelDropdown, { thinkingLevels: [], currentThinking: 'Default', onSelect: () => {} }),
    );

    const trigger = host.querySelector('button') as HTMLButtonElement;
    expect(trigger.disabled).toBe(true);
    await act(async () => {
      trigger.click();
    });
    expect(document.body.querySelector('[role="listbox"]')).toBeNull();
  });
});
