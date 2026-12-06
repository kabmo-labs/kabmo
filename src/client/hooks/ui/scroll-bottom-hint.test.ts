/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `useScrollableBelow`: is there content under the fold?
 *
 * The About card draws a jump control from this flag, so the two failures that
 * matter are the ones a scroll event alone cannot catch: content that ARRIVES
 * after mount (rows from a probe) and a viewport that SHRINKS (the card is
 * bounded by the window). happy-dom does no layout, so the geometry is faked —
 * the same choice the timeline's scroll specs make.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import type { h as PreactH, render as PreactRender } from 'preact';
import type { act as PreactAct } from 'preact/test-utils';
import type { RefObject } from 'preact';
import type { useScrollableBelow as UseScrollableBelow } from '@/client/hooks/ui/scroll-bottom-hint';

let useScrollableBelow: typeof UseScrollableBelow;
let h: typeof PreactH;
let render: typeof PreactRender;
let act: typeof PreactAct;

/** ResizeObserver the test fires by hand; the hook builds one per effect run. */
class StubResizeObserver {
  static latest: StubResizeObserver | null = null;
  constructor(private readonly callback: () => void) {
    StubResizeObserver.latest = this;
  }
  observe() {}
  unobserve() {}
  disconnect() {}
  fire() {
    this.callback();
  }
}

interface Geometry {
  scrollHeight: number;
  clientHeight: number;
  scrollTop: number;
}

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event', 'ResizeObserver'] as const;

beforeAll(async () => {
  const win = new Window({ url: 'http://localhost' });
  for (const key of DOM_GLOBALS) {
    (globalThis as Record<string, unknown>)[key] = (win as unknown as Record<string, unknown>)[key];
  }
  (globalThis as Record<string, unknown>).ResizeObserver = StubResizeObserver;
  // Preact binds its environment at module evaluation time: the imports have to
  // land after the DOM globals exist.
  ({ useScrollableBelow } = await import('@/client/hooks/ui/scroll-bottom-hint'));
  ({ h, render } = await import('preact'));
  ({ act } = await import('preact/test-utils'));
});

afterAll(() => {
  for (const key of DOM_GLOBALS) delete (globalThis as Record<string, unknown>)[key];
});

function installGeometry(el: HTMLElement, geometry: Geometry) {
  for (const [key, value] of Object.entries(geometry)) {
    Object.defineProperty(el, key, { get: () => value, configurable: true });
  }
}

interface ProbeProps {
  seen: { current: boolean | null };
  targetRef: RefObject<HTMLDivElement | null>;
  /** Rendered as the scroller's content, so the hook has a second observed box. */
  rows: number;
}

function Probe(props: ProbeProps) {
  props.seen.current = useScrollableBelow(props.targetRef);
  return h(
    'div',
    { ref: props.targetRef },
    h('div', { 'data-content': '' }, Array.from({ length: props.rows }, (_, index) => h('p', { key: index }, `row ${index}`))),
  );
}

async function mount(geometry: Geometry, rows = 3): Promise<{
  seen: { current: boolean | null };
  node: HTMLDivElement;
  scroller: HTMLDivElement;
}> {
  const seen: { current: boolean | null } = { current: null };
  const targetRef: RefObject<HTMLDivElement | null> = { current: null };
  const node = document.createElement('div');
  document.body.appendChild(node);
  await act(async () => { render(h(Probe, { seen, targetRef, rows }), node); });
  const scroller = targetRef.current!;
  installGeometry(scroller, geometry);
  return { seen, node, scroller };
}

function unmount(node: HTMLDivElement) {
  render(null, node);
  node.remove();
}

describe('useScrollableBelow', () => {
  test('true when the content is taller than the viewport', async () => {
    const { seen, node, scroller } = await mount({ scrollHeight: 800, clientHeight: 400, scrollTop: 0 });
    await act(async () => { StubResizeObserver.latest!.fire(); });
    expect(seen.current).toBe(true);
    unmount(node);
    expect(scroller.isConnected).toBe(false);
  });

  test('false when everything fits', async () => {
    const { seen, node } = await mount({ scrollHeight: 400, clientHeight: 400, scrollTop: 0 });
    await act(async () => { StubResizeObserver.latest!.fire(); });
    expect(seen.current).toBe(false);
    unmount(node);
  });

  test('false at the tail, true again above it', async () => {
    const { seen, node, scroller } = await mount({ scrollHeight: 800, clientHeight: 400, scrollTop: 400 });
    await act(async () => { scroller.dispatchEvent(new Event('scroll')); });
    expect(seen.current).toBe(false);

    installGeometry(scroller, { scrollHeight: 800, clientHeight: 400, scrollTop: 200 });
    await act(async () => { scroller.dispatchEvent(new Event('scroll')); });
    expect(seen.current).toBe(true);
    unmount(node);
  });

  test('re-measures when the CONTENT grows, without a scroll event', async () => {
    // Rows arrive after the store's read; nothing scrolls, yet the list now
    // has more below than it did a moment ago.
    const { seen, node, scroller } = await mount({ scrollHeight: 400, clientHeight: 400, scrollTop: 0 });
    await act(async () => { StubResizeObserver.latest!.fire(); });
    expect(seen.current).toBe(false);

    installGeometry(scroller, { scrollHeight: 900, clientHeight: 400, scrollTop: 0 });
    await act(async () => { StubResizeObserver.latest!.fire(); });
    expect(seen.current).toBe(true);
    unmount(node);
  });

  test('re-measures when the VIEWPORT shrinks', async () => {
    const { seen, node, scroller } = await mount({ scrollHeight: 500, clientHeight: 500, scrollTop: 0 });
    await act(async () => { StubResizeObserver.latest!.fire(); });
    expect(seen.current).toBe(false);

    installGeometry(scroller, { scrollHeight: 500, clientHeight: 300, scrollTop: 0 });
    await act(async () => { StubResizeObserver.latest!.fire(); });
    expect(seen.current).toBe(true);
    unmount(node);
  });

  test('keeps its answer while the scroller has no layout (0x0)', async () => {
    // A hidden phone drawer mounts its subtree at 0x0: that is not "fits".
    const { seen, node, scroller } = await mount({ scrollHeight: 800, clientHeight: 400, scrollTop: 0 });
    await act(async () => { StubResizeObserver.latest!.fire(); });
    expect(seen.current).toBe(true);

    installGeometry(scroller, { scrollHeight: 0, clientHeight: 0, scrollTop: 0 });
    await act(async () => { StubResizeObserver.latest!.fire(); });
    expect(seen.current).toBe(true);
    unmount(node);
  });
});
