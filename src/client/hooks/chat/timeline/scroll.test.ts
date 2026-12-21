/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Chat timeline scroll contract. Both behaviours here were the bug:
 *
 * 1. The jump that follows a session's committed history used the follow-gated
 *    `scrollToBottom`, and follow mode belongs to the mounted view, not to the
 *    session being opened — a user who scrolled up before switching left it
 *    disengaged, so the newly opened session painted at `scrollTop = 0` with no
 *    scroll event to re-engage it and stayed there. Verified live in the
 *    chamber: scroll up in session A, open session B, viewport pinned at the
 *    head with the jump button showing until it was clicked.
 * 2. Nothing re-pinned the tail when content grew while the viewport was
 *    pinned (a prepended window, a late Shiki/mermaid/image layout), so a jump
 *    target measured a frame earlier — or at open time — was stranded.
 *
 * The reading-back hysteresis is its own file (`scroll-reading-back.test.ts`),
 * because the two halves of that contract — the composer shrinking and the
 * threshold that releases it — are a different feature from the follow gate.
 */

import { afterAll, beforeAll, describe, expect, jest as fakeTimers, test } from 'bun:test';
import type { ScrollProbe } from '@/client/hooks/chat/timeline/scroll-probe.test-util';

let p: ScrollProbe;

beforeAll(async () => {
  // Dynamic: the harness installs the DOM globals BEFORE Preact and the hooks
  // evaluate, which a static import would pre-empt (see the harness header).
  const { setupScrollProbe } = await import('@/client/hooks/chat/timeline/scroll-probe.test-util');
  p = await setupScrollProbe();
});

afterAll(() => {
  p.teardown();
});

describe('timeline scroll', () => {
  test('opening a session jumps to the tail even after the user scrolled up', async () => {
    p.scrolled.length = 0;
    p.geometry.top = 0;
    p.geometry.height = 5000;
    const probe = await p.mountProbe('a', [p.message('a1')]);
    const scroll = () => probe.holder.current!;

    await p.updateProbe(probe, 'a', [p.message('a1'), p.message('a2')]);
    expect(probe.el.scrollTop).toBe(p.geometry.height - p.geometry.viewport);

    // The user reads back — a wheel is what makes the upward move THEIRS (see
    // `handleScroll`: a layout correction may not take the viewport back).
    // Follow disengages, and that state outlives the session it was set in.
    await p.act(() => { probe.el.dispatchEvent(new Event('wheel')); });
    probe.el.scrollTop = 100;
    expect(scroll().followRef.current).toBe(false);

    // Session switch: the container paints empty first (the skeleton), the
    // committed history lands a commit later.
    await p.updateProbe(probe, 'b', []);
    p.scrolled.length = 0;
    await p.updateProbe(probe, 'b', [p.message('b1')]);

    expect(scroll().followRef.current).toBe(true);
    expect(p.scrolled.length).toBe(1);
    expect(p.scrolled[0].behavior).toBe('instant');
    expect(p.scrolled[0].top).toBe(p.geometry.height);
    expect(probe.el.scrollTop).toBe(p.geometry.height - p.geometry.viewport);
    await p.unmountProbe(probe);
  });

  test('a stream chunk may not move an unpinned viewport, a jump may', async () => {
    p.scrolled.length = 0;
    p.geometry.top = 0;
    p.geometry.height = 5000;
    const probe = await p.mountProbe('a', [p.message('a1')]);
    const scroll = () => probe.holder.current!;

    await p.act(() => { scroll().jumpToBottom('instant'); });
    expect(scroll().followRef.current).toBe(true);
    expect(probe.el.scrollTop).toBe(p.geometry.height - p.geometry.viewport);
    expect(scroll().jumpCountRef.current).toBe(1);
    expect(scroll().jumpActiveRef.current).toBe(true);

    // The user reads back (a wheel, then the viewport moves up). A stream chunk
    // must not yank it down...
    await p.act(() => { probe.el.dispatchEvent(new Event('wheel')); });
    probe.el.scrollTop = 100;
    expect(scroll().followRef.current).toBe(false);
    p.scrolled.length = 0;
    await p.act(() => { scroll().scrollToBottom('smooth'); });
    expect(p.scrolled.length).toBe(0);

    // ...while the explicit jump bypasses the gate and re-engages it.
    await p.act(() => { scroll().jumpToBottom('instant'); });
    expect(p.scrolled.length).toBe(1);
    expect(scroll().followRef.current).toBe(true);
    expect(probe.el.scrollTop).toBe(p.geometry.height - p.geometry.viewport);
    expect(scroll().jumpCountRef.current).toBe(2);
    await p.unmountProbe(probe);
  });

  test('a layout correction may not stop the stream from following', async () => {
    p.scrolled.length = 0;
    p.geometry.top = 0;
    p.geometry.height = 5000;
    p.geometry.viewport = 500;
    const probe = await p.mountProbe('a', [p.message('a1')]);
    const scroll = () => probe.holder.current!;

    // Pinned to the tail, no jump in flight: the state a running stream is in.
    await p.act(() => { scroll().jumpToBottom('instant'); });
    await p.act(() => { probe.el.scrollTo({ top: p.geometry.height, behavior: 'instant' }); });
    await p.flushFrames(6);
    expect(scroll().followRef.current).toBe(true);
    expect(scroll().jumpActiveRef.current).toBe(false);

    // The row window measured a row ABOVE the viewport 300 px shorter than its
    // estimate, so the anchor correction moved the viewport UP with nobody
    // behind it. Read as the reader taking the viewport back, that turned
    // `follow` off for the rest of the run — the reported "the stream stops
    // scrolling and I have to scroll down myself". No wheel, no touch: it is
    // not the reader's.
    probe.el.scrollTop = p.geometry.height - p.geometry.viewport - 300;
    expect(scroll().followRef.current).toBe(true);

    // The next chunk still lands the tail.
    p.scrolled.length = 0;
    await p.act(() => { scroll().scrollToBottom('instant'); });
    expect(p.scrolled.length).toBe(1);
    expect(probe.el.scrollTop).toBe(p.geometry.height - p.geometry.viewport);

    // The reader's own upward move is the one that still disengages it.
    await p.act(() => { probe.el.dispatchEvent(new Event('wheel')); });
    probe.el.scrollTop = 100;
    expect(scroll().followRef.current).toBe(false);
    await p.unmountProbe(probe);
  });

  test('the jump guard releases when the landing SETTLES, not on a clock', async () => {
    p.scrolled.length = 0;
    p.geometry.top = 0;
    p.geometry.height = 5000;
    const probe = await p.mountProbe('a', [p.message('a1')]);
    const scroll = () => probe.holder.current!;

    // A long session on a slow device is still animating seconds later. A guard
    // released by a timer here is a guard released mid-flight: the paging
    // trigger it was holding off then fires at the top of history, and the
    // window it pages is one the jump must outrun.
    fakeTimers.useFakeTimers({ doNotFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    await p.act(() => { scroll().jumpToBottom('smooth'); });
    expect(scroll().jumpActiveRef.current).toBe(true);
    await p.act(() => { fakeTimers.advanceTimersByTime(10_000); });
    expect(scroll().jumpActiveRef.current).toBe(true);
    fakeTimers.useRealTimers();

    // Landed: the guard lets go, so history paging is not blocked for good.
    await p.act(() => { probe.el.scrollTo({ top: p.geometry.height, behavior: 'instant' }); });
    await p.flushFrames(6);
    expect(scroll().jumpActiveRef.current).toBe(false);
    await p.unmountProbe(probe);
  });

  test('a jump that lands short re-aims instead of leaving the button up', async () => {
    p.scrolled.length = 0;
    p.geometry.top = 0;
    p.geometry.height = 5000;
    const probe = await p.mountProbe('a', [p.message('a1')]);
    const scroll = () => probe.holder.current!;

    // A smooth scroll that never moves: the browser dropped it because the rows
    // it was scrolling through were replaced by the mounted window. This is the
    // reported "the button does nothing until I scroll the rest myself".
    p.scrolled.length = 0;
    await p.act(() => { scroll().jumpToBottom('smooth'); });
    expect(p.scrolled.length).toBe(1);
    expect(probe.el.scrollTop).toBe(0);

    await p.flushFrames(8);
    // The watch re-aimed on its own rather than giving up.
    expect(p.scrolled.length).toBeGreaterThan(1);
    expect(p.scrolled.at(-1)?.top).toBe(p.geometry.height);
    await p.unmountProbe(probe);
  });

  test('a layout clamp may not cancel a jump in flight; real input still may', async () => {
    p.scrolled.length = 0;
    p.geometry.top = 0;
    p.geometry.height = 5000;
    const probe = await p.mountProbe('a', [p.message('a1')]);
    const scroll = () => probe.holder.current!;

    await p.act(() => { scroll().jumpToBottom('instant'); });
    expect(scroll().jumpActiveRef.current).toBe(true);

    // A measurement replaced an estimate with a taller height and the browser
    // clamped `scrollTop` UP. Nobody touched the scroller: the jump stands.
    probe.el.scrollTop = 300;
    expect(scroll().followRef.current).toBe(true);
    expect(scroll().jumpActiveRef.current).toBe(true);

    // The reader themselves: a wheel, then the viewport moves up. The jump must
    // stand down rather than keep pulling the tail under them.
    await p.act(() => { probe.el.dispatchEvent(new Event('wheel')); });
    probe.el.scrollTop = 100;
    expect(scroll().followRef.current).toBe(false);
    expect(scroll().jumpActiveRef.current).toBe(false);
    await p.unmountProbe(probe);
  });

  test('content growing while pinned re-pins the tail; while reading it does not', async () => {
    p.scrolled.length = 0;
    p.geometry.top = 0;
    p.geometry.height = 5000;
    const probe = await p.mountProbe('a', [p.message('a1')]);
    const scroll = () => probe.holder.current!;

    await p.updateProbe(probe, 'a', [p.message('a1')]);
    expect(probe.el.scrollTop).toBe(p.geometry.height - p.geometry.viewport);

    // A prepended window / a late layout: the tail moved down by 800px.
    p.geometry.height += 800;
    const observer = p.StubResizeObserver.latest();
    p.scrolled.length = 0;
    await p.act(() => { observer.fire(); });
    // The delivery itself writes nothing — that is the loop fix.
    expect(p.scrolled.length).toBe(0);
    await p.flushFrames();
    expect(p.scrolled.length).toBe(1);
    expect(p.scrolled[0].behavior).toBe('instant');
    expect(probe.el.scrollTop).toBe(p.geometry.height - p.geometry.viewport);

    // Reading back (a wheel, then the viewport moves up): the same growth must
    // leave the viewport alone.
    await p.act(() => { probe.el.dispatchEvent(new Event('wheel')); });
    probe.el.scrollTop = 400;
    p.scrolled.length = 0;
    p.geometry.height += 800;
    await p.act(() => { p.StubResizeObserver.latest().fire(); });
    await p.flushFrames();
    expect(p.scrolled.length).toBe(0);
    expect(probe.el.scrollTop).toBe(400);
    expect(scroll().followRef.current).toBe(false);
    await p.unmountProbe(probe);
  });

  test('an instant jump re-aims instantly when a measurement moves the tail', async () => {
    p.scrolled.length = 0;
    p.geometry.top = 0;
    p.geometry.height = 5000;
    p.geometry.viewport = 500;
    const probe = await p.mountProbe('a', [p.message('a1')]);
    const scroll = () => probe.holder.current!;
    await p.updateProbe(probe, 'a', [p.message('a1')]);
    expect(probe.el.scrollTop).toBe(4500);
    expect(scroll().jumpActiveRef.current).toBe(false);

    // The open jump is issued against an ESTIMATE; the first window's
    // measurements move the tail down before the landing watch has settled.
    p.scrolled.length = 0;
    await p.act(() => { scroll().jumpToBottom('instant'); });
    expect(scroll().jumpActiveRef.current).toBe(true);
    p.geometry.height += 800;
    await p.flushFrames(4);

    // Every re-aim repeats the jump's OWN motion. A smooth re-aim here is the
    // ~700 ms animated open measured in the browser (scrollTop 14 109 → 16 033
    // over 21 frames, the mounted window sliding the whole way).
    expect(p.scrolled.length).toBeGreaterThan(0);
    expect(p.scrolled.every((record) => record.behavior === 'instant')).toBe(true);
    expect(probe.el.scrollTop).toBe(5800 - 500);
    await p.unmountProbe(probe);
  });

  test('the composer growing under the timeline re-pins the tail in the same delivery', async () => {
    p.scrolled.length = 0;
    p.geometry.top = 0;
    p.geometry.height = 5000;
    p.geometry.viewport = 500;
    const probe = await p.mountProbe('a', [p.message('a1')]);
    await p.updateProbe(probe, 'a', [p.message('a1')]);
    expect(probe.el.scrollTop).toBe(4500);

    // The composer grows by 22px: the scroller shrinks, the content does not.
    // Deferring this pin painted one frame with the last row's bottom 22px past
    // the scroller's edge (measured while typing), so the delivery itself must
    // land it — a `scrollTop` write cannot resize the container, so it cannot
    // re-trigger this observer.
    p.geometry.viewport = 478;
    p.scrolled.length = 0;
    await p.act(() => { p.StubResizeObserver.latest().fireContainer(); });
    expect(p.scrolled.length).toBe(1);
    expect(p.scrolled[0].behavior).toBe('instant');
    expect(probe.el.scrollTop).toBe(5000 - 478);

    p.geometry.viewport = 500;
    await p.unmountProbe(probe);
  });

  test('a delivery storm collapses to one pin, and none of them writes inside the delivery', async () => {
    p.scrolled.length = 0;
    p.geometry.top = 0;
    p.geometry.height = 5000;
    const probe = await p.mountProbe('a', [p.message('a1')]);

    await p.updateProbe(probe, 'a', [p.message('a1')]);
    p.scrolled.length = 0;

    // A panel-width transition delivers a new box every frame. Each delivery
    // used to write `scrollTop` synchronously, which is what made the browser
    // re-run its observers within the frame and eventually report a
    // ResizeObserver loop; the deferred pin coalesces the whole burst into one.
    const observer = p.StubResizeObserver.latest();
    p.geometry.height += 800;
    await p.act(() => { observer.fire(); });
    p.geometry.height += 800;
    await p.act(() => { observer.fire(); });
    p.geometry.height += 800;
    await p.act(() => { observer.fire(); });
    expect(p.scrolled.length).toBe(0);

    await p.flushFrames();
    expect(p.scrolled.length).toBe(1);
    expect(probe.el.scrollTop).toBe(p.geometry.height - p.geometry.viewport);
    await p.unmountProbe(probe);
  });
});
