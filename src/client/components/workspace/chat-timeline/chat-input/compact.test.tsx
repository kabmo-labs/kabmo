/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's compact state.
 *
 * A reader scrolled back through the transcript with an empty draft gets the
 * height back on BOTH layouts — but not by shrinking the box: the textarea is
 * REMOVED, and the attachment row carries a "Type here" target that brings it
 * back. Shrinking it instead left a focusable element with no usable pixels and
 * a sentence-long placeholder clipped mid-word, and it kept the composer at a
 * height it was supposed to give away.
 *
 * These pin the states that make that work: compact has no textarea and one
 * target, a tap on the target restores the box and focuses it, and a draft (or
 * a focused composer) never enters compact at all. A desktop compacts too: its
 * dock sits under the transcript, so the height is reading space there as well.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ChatInput } from '@/client/components/workspace/chat-timeline/chat-input';
import { delay } from '@/client/hooks/chat/composer/file-reads';
import { restoreRealtime, silenceRealtime } from '@/test-support/silent-socket';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (nativeGlobals[key] === undefined) delete target[key];
    else target[key] = nativeGlobals[key];
  }
});

let container: HTMLElement | null = null;

beforeEach(() => {
  // Per case, because `restoreRealtime` clears the constructor: the composer's
  // model picker subscribes on every mount, and this origin has no listener to
  // reach, so a real dial would fail after the globals are restored.
  silenceRealtime();
});

afterEach(async () => {
  // UNMOUNT, then drain while this window still exists — the same teardown
  // `stretch-send.test.tsx` states for the same component. `container.remove()`
  // alone left the whole `ChatInput` mounted: its model picker keeps a realtime
  // subscription and a reconnect timer, and Preact's effect flush is deferred,
  // so a render landed after `afterAll` deleted the globals and threw
  // `ReferenceError: document is not defined` inside whichever file bun ran
  // next. Measured on the Windows gate: `8648 pass, 0 fail, 1 error`, exit 1.
  // The drain is a BARE timer — wrapping it in `act` queues another flush.
  const host = container;
  if (host) {
    await act(async () => { render(null, host); });
    host.remove();
  }
  container = null;
  // The composer's model picker subscribes to the realtime topic, and its
  // reconnect timer outlives this file's DOM. `restoreRealtime` resets the
  // client AND puts the real constructor back, so the silence does not follow
  // this file into the next one.
  restoreRealtime();
  await delay(50);
});

interface MountOptions {
  shrinkWhileReading?: boolean;
  value?: string;
  variant?: 'desktop' | 'mobile';
  expandable?: boolean;
}

async function paint(host: HTMLElement, {
  shrinkWhileReading = false,
  value = '',
  variant = 'mobile',
  expandable = false,
}: MountOptions = {}): Promise<void> {
  await act(async () => {
    // No `SessionStateProvider`: the composer reads no session UI state, and the
    // provider's own load kicks a realtime reconnect that outlives this file and
    // throws `window is not defined` after teardown.
    render(
      h(ChatInput, {
        value,
        onChange: () => {},
        onSend: () => {},
        isGenerating: false,
        composerModelRef: { current: null },
        variant,
        expandable,
        shrinkWhileReading,
        sessionId: 'composer-compact-test',
      }),
      host,
    );
  });
}

async function mount(options: MountOptions = {}): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  await paint(host, options);
  container = host;
  return host;
}

/** Re-render the same card in place, so its own state (stretch) survives. */
async function rerender(host: HTMLElement, options: MountOptions = {}): Promise<void> {
  await paint(host, options);
}

const textarea = (el: HTMLElement) => el.querySelector('textarea');
const typeHere = (el: HTMLElement) =>
  Array.from(el.querySelectorAll('button')).find((b) => (b.textContent ?? '').trim() === 'Type here') ?? null;

describe('compact composer', () => {
  test('a scrolled-back phone with an empty draft renders no textarea at all', async () => {
    const el = await mount({ shrinkWhileReading: true });
    expect(textarea(el)).toBeNull();
  });

  test('…and offers exactly one target that says what tapping it does', async () => {
    const el = await mount({ shrinkWhileReading: true });
    const target = typeHere(el);
    expect(target).not.toBeNull();
    expect(target!.tagName).toBe('BUTTON');
  });

  test('a draft keeps the box: the reader is writing, not reading', async () => {
    const el = await mount({ shrinkWhileReading: true, value: 'half a prompt' });
    expect(textarea(el)).not.toBeNull();
    expect(typeHere(el)).toBeNull();
  });

  test('a desktop compacts too — its dock also sits under the transcript', async () => {
    const el = await mount({ shrinkWhileReading: true, variant: 'desktop' });
    expect(textarea(el)).toBeNull();
    expect(typeHere(el)).not.toBeNull();
  });

  test('a stretched composer is never taken back by the scroll position', async () => {
    const el = await mount({ shrinkWhileReading: false, variant: 'desktop', expandable: true });
    const maximize = el.querySelector('button[aria-label="Maximize composer"]') as HTMLButtonElement;
    await act(async () => { maximize.click(); });
    // The reader scrolled back AFTER opening the big box: the card they asked
    // for must not collapse under them.
    await rerender(el, { shrinkWhileReading: true, variant: 'desktop', expandable: true });
    expect(textarea(el)).not.toBeNull();
    expect(typeHere(el)).toBeNull();
  });

  test('tapping the target brings the textarea back, focused', async () => {
    const el = await mount({ shrinkWhileReading: true });
    const target = typeHere(el)!;
    // POINTERDOWN, not click: pressing the target expands the composer, which
    // removes the button the finger is still on — so the browser never emits a
    // click at all (measured in Chromium: `pd:BUTTON` with no `click` after it).
    await act(async () => { target.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true })); });
    const box = textarea(el);
    expect(box).not.toBeNull();
    // The tap ends where the reader aimed it: the caret is in the box, which is
    // also what stops the scroll position from collapsing it again.
    expect(document.activeElement).toBe(box);
  });

  test('tapping a control inside the compact card does not also re-open it', async () => {
    const el = await mount({ shrinkWhileReading: true });
    const paperclip = el.querySelector('button[title="Attach file or image"]') as HTMLButtonElement;
    await act(async () => { paperclip.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true })); });
    // The paperclip owns its own click; the card must not turn it into a reopen.
    expect(textarea(el)).toBeNull();
  });

  test('in the normal state, tapping the card focuses the draft instead of doing nothing', async () => {
    const el = await mount({ shrinkWhileReading: false });
    const box = textarea(el)!;
    // The header row is the line the paperclip lives on; a click on its padding
    // is a click on the composer, and the caret should land in the draft.
    const header = el.querySelector('button[title="Attach file or image"]')!.parentElement!;
    await act(async () => { header.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true })); });
    expect(document.activeElement).toBe(box);
  });
});
