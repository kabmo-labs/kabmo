/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * When a mermaid render is allowed to start.
 *
 * Streaming replaces the container's `innerHTML` on every chunk. A render
 * started per frame targeted a node the next chunk threw away, and — because
 * the first render of the final node had no later content change to retry it —
 * one transient failure left the diagram on `error` until a reload. The hook
 * therefore renders only after the markup goes quiet, keeps cached SVGs
 * synchronous, and retries an errored block exactly once.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { useRef } from 'preact/hooks';
import { Window } from 'happy-dom';
import { MERMAID_SETTLE_MS, useMermaidHydration } from '@/client/hooks/ui/markdown-hydration';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;
let calls: Array<{ cachedOnly: boolean; source: string | null }>;
let failFullRender: boolean;
/** happy-dom does not put the observer on `globalThis`; the hook reads it there. */
let nativeMutationObserver: unknown;

const fakeHydrate = async (root: ParentNode, options: { cachedOnly?: boolean } = {}) => {
  const block = root.querySelector<HTMLElement>('.mermaid-block');
  calls.push({ cachedOnly: options.cachedOnly === true, source: block?.dataset.source ?? null });
  if (!options.cachedOnly && failFullRender && block) block.dataset.mermaidState = 'error';
  return { rendered: 1, failed: 0 };
};

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  installDomGlobals(win);
  const target = globalThis as unknown as Record<string, unknown>;
  nativeMutationObserver = target.MutationObserver;
  target.MutationObserver = (win as unknown as Record<string, unknown>).MutationObserver;
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  if (nativeMutationObserver === undefined) delete target.MutationObserver;
  else target.MutationObserver = nativeMutationObserver;
  restoreDomGlobals();
});

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  calls = [];
  failFullRender = false;
});

afterEach(() => {
  render(null, container);
  container.remove();
});

function Probe({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const diagramBlock = useRef<HTMLElement | null>(null);
  useMermaidHydration({
    container: ref,
    html,
    active: true,
    diagramBlock,
    onDiagramBlock: () => {},
    hydrate: fakeHydrate,
  });
  return <div ref={ref} dangerouslySetInnerHTML={{ __html: html }} />;
}

const markup = (source: string) =>
  `<div class="mermaid-block" data-mermaid-state="pending" data-source="${source}"></div>`;

function sleep(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
}

const mount = (html: string) => {
  act(() => {
    render(<Probe html={html} />, container);
  });
};

describe('useMermaidHydration scheduling', () => {
  test('a mount restores the cache at once and renders once after settling', async () => {
    mount(markup('a'));
    expect(calls).toHaveLength(1);
    expect(calls[0]?.cachedOnly).toBe(true);

    await sleep(MERMAID_SETTLE_MS + 80);
    expect(calls.filter((call) => !call.cachedOnly)).toEqual([{ cachedOnly: false, source: 'a' }]);
  });

  test('streaming frames do not start a render; the last frame gets one', async () => {
    mount(markup('a'));
    for (const source of ['b', 'c', 'd', 'e']) {
      await sleep(20);
      act(() => {
        render(<Probe html={markup(source)} />, container);
      });
    }
    // Every frame restored from the cache at most; nothing rendered mid-stream.
    expect(calls.filter((call) => !call.cachedOnly)).toHaveLength(0);

    await sleep(MERMAID_SETTLE_MS + 80);
    expect(calls.filter((call) => !call.cachedOnly)).toEqual([{ cachedOnly: false, source: 'e' }]);
  });

  test('an errored block is retried once and then left to the Refresh button', async () => {
    failFullRender = true;
    mount(markup('a'));

    await sleep(MERMAID_SETTLE_MS + 700);
    expect(calls.filter((call) => !call.cachedOnly)).toHaveLength(2);
    expect(container.querySelector('.mermaid-block')?.getAttribute('data-mermaid-state')).toBe('error');
  });

  test('unmounting before the content settles cancels the render', async () => {
    mount(markup('a'));
    act(() => {
      render(null, container);
    });
    await sleep(MERMAID_SETTLE_MS + 80);
    expect(calls.filter((call) => !call.cachedOnly)).toHaveLength(0);
  });
});
