/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer trigger's provider/model label.
 *
 * The trigger showed `kenari • Deepseek-V4-1-Flash` as `kena… • Deepse…` on a
 * 412px phone with 64px of unused room beside it. Two hardcoded caps were the
 * cause, and neither could see the space it was sitting in:
 *
 * - the WRAPPER carried `max-w-[58%]` on the phone, a share of the toolbar
 *   that ignores the four controls to its right;
 * - the LABEL carried `max-w-[280px]`, a fixed budget that has nothing to do
 *   with the panel width (the chat column is 320px wide on a 1440px screen).
 *
 * Measured before/after at a 412px viewport: the label went 117px → 210px
 * available and the model name 80px → 110px, with the toolbar reporting no
 * overflow and the action strip still ending 12px inside its own edge.
 *
 * The rule this file pins is the one that has to hold at EVERY width: the
 * model name is the only thing that gives up width. The provider is an
 * identity ("kenari" and "kenari-jatis" are different accounts), so shrinking
 * it first made two accounts render as the same `kena…`.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ModelDropdown } from '@/client/components/workspace/model-dropdown/index';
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
  // `/api/models` is cached at MODULE level for a minute, so a file that ran
  // earlier in the same `bun test` process leaves its own answer in place and
  // this suite's fetch stub is never consulted — the trigger then draws
  // initials from a response with no `providerIconUrl`. Measured on the Ubuntu
  // gate as `Received: null` in the catalog-fallback case alone, while a
  // single-file run passed every time. The same call opens the other suites
  // that read this endpoint.
  invalidateModelsCache();
  // The picker reads the `models` topic on mount, and this window has no origin
  // (`about:blank`), so a real dial would target `ws:///api/realtime/ws` and
  // fail asynchronously — after this suite has restored the globals, which
  // reports as an unhandled error in the NEXT file. The channel is not what this
  // file measures.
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

function mount(className: string, model: AIModelOption = MODEL): HTMLElement {
  act(() => {
    render(h(ModelDropdown, { selectedModel: model, className }), container);
  });
  return container;
}

/** The trigger button is the only one carrying the provider • model title. */
function trigger(el: HTMLElement): HTMLButtonElement {
  const button = el.querySelector('button[title]') as HTMLButtonElement | null;
  if (!button) throw new Error('model trigger button not found');
  return button;
}

function labelParts(el: HTMLElement): { provider: HTMLElement; separator: HTMLElement; model: HTMLElement } {
  const provider = el.querySelector('button[title] > span > span') as HTMLElement | null;
  const separator = provider?.nextElementSibling as HTMLElement | null;
  const model = separator?.nextElementSibling as HTMLElement | null;
  if (!provider || !separator || !model) throw new Error('label parts not found');
  return { provider, separator, model };
}

describe('composer model trigger label', () => {
  test('grows to its content instead of a fixed px budget', () => {
    // `max-w-[280px]` is what truncated a 216px model name inside a 968px
    // toolbar; the cap has to come from the flex parent, not from a constant.
    const { provider, model } = labelParts(mount('min-w-0'));
    const label = provider.parentElement!;

    expect(label.className).not.toContain('max-w-');
    expect(provider.className).toContain('truncate');
    expect(model.className).toContain('truncate');
  });

  test('ellipsizes provider and model, never the level, and keeps the model widest', () => {
    // The level is the choice the trigger always has to report, so it is the one
    // part that may not be cut. The provider is capped at 30% so the model keeps
    // the majority of the label and stays the readable half.
    act(() => {
      render(
        h(ModelDropdown, { selectedModel: MODEL, thinkingLevels: ['off', 'high'], currentThinking: 'high' }),
        container,
      );
    });
    const { provider, separator, model } = labelParts(container);
    const levelSeparator = model.nextElementSibling as HTMLElement | null;
    const level = levelSeparator?.nextElementSibling as HTMLElement | null;
    if (!levelSeparator || !level) throw new Error('level part not found');

    expect(provider.className).toContain('min-w-0');
    expect(provider.style.flex).toBe('0 100 auto');
    expect(provider.style.minWidth).toBe('4ch');
    expect(provider.style.maxWidth).toBe('');
    expect(provider.className).toContain('truncate');
    expect(separator.className).toContain('shrink-0');
    expect(model.className).toContain('min-w-0');
    expect(model.className).toContain('truncate');
    expect(model.style.flex).toBe('');
    expect(provider.parentElement?.className).toContain('text-left');
    expect(levelSeparator.className).toContain('shrink-0');
    expect(level.className).toContain('shrink-0');
    expect(level.className).not.toContain('truncate');
    expect(level.textContent).toBe('high');
  });

  test('the trigger itself may shrink on every layout', () => {
    // The phone-only `max-w-[58%]` made the trigger a property of the layout
    // rather than of the room beside it: a 479px viewport left 64px unused.
    const button = trigger(mount('min-w-0'));
    expect(button.className).toContain('min-w-0');
    expect(button.className).not.toContain('max-w-[58%]');
  });

  test('names both halves in the title, so an ellipsis never hides the identity', () => {
    const button = trigger(mount('min-w-0'));
    expect(button.title).toBe('kenari • Deepseek-V4-1-Flash');
  });
});

describe('trigger mark for a provider whose own icon was fetched', () => {
  test('falls back to the CATALOG row when the selection prop is a bare provider/id pair', async () => {
    // The composer hands the selection back as `{provider, id}` — it carries
    // neither `providerIcon` nor `providerIconUrl`. Reading only the prop made
    // the trigger draw initials for a provider whose logo the picker itself was
    // showing one row below.
    silenceRealtime();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({
      models: {},
      modelList: [{
        id: MODEL.id,
        name: MODEL.name,
        provider: MODEL.provider,
        providerIconUrl: '/api/provider-icon?slug=kenari&v=1700000000000',
        thinkingLevels: ['off'],
      }],
      defaultModel: null,
      thinkingLevels: {},
    }), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
    try {
      act(() => {
        render(h(ModelDropdown, { selectedModel: { id: MODEL.id, name: MODEL.name, provider: MODEL.provider } }), container);
      });
      // Drive the catalog fetch to completion by FLUSHING, not by waiting. The
      // trigger starts with initials and swaps in the logo once the fetch's
      // promise chain settles, and that chain is microtasks only — the stub
      // answers an already-resolved `Response`. A fixed sleep was a guess about
      // one round trip plus a re-render, measured on the Ubuntu gate as
      // `Received: null` while the same file passed locally eight runs running.
      const findImage = (): HTMLImageElement | null => container.querySelector('button[title] img');
      for (let i = 0; i < 50 && !findImage(); i += 1) {
        await act(async () => {
          for (let tick = 0; tick < 8; tick += 1) await Promise.resolve();
        });
      }
      const image = findImage();
      expect(image).not.toBeNull();
      expect(image?.getAttribute('src')).toContain('/api/provider-icon');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('thinking level in the model trigger', () => {
  test('rides the label and the title when the model exposes a ladder', () => {
    act(() => {
      render(
        h(ModelDropdown, {
          selectedModel: MODEL,
          thinkingLevels: ['off', 'low', 'high'],
          currentThinking: 'low',
        }),
        container,
      );
    });

    const button = trigger(container);
    expect(button.title).toBe('kenari • Deepseek-V4-1-Flash • low');
    expect(button.textContent).toContain('•low');
  });

  test('is absent when the model exposes no levels', () => {
    act(() => {
      render(h(ModelDropdown, { selectedModel: MODEL, thinkingLevels: [], currentThinking: 'auto' }), container);
    });
    expect(trigger(container).title).toBe('kenari • Deepseek-V4-1-Flash');
  });
});
