/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Ghost text through the real composer: the debounced request, the painted
 * suffix, and both ways of taking it (Tab, and a pointer tap for the phone).
 *
 * A hook-only test would miss the mirror's placement and the key handler's
 * order; the assertions here are about the textarea's value and the feedback
 * omp receives after the operator acts.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h } from 'preact';
import { render } from 'preact/compat';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import { ComposerTextarea } from '@/client/components/common/ComposerTextarea';
import { WORD_PREDICTION_DEBOUNCE_MS } from '@/client/hooks/chat/composer/use-word-prediction';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const nativeFetch = globalThis.fetch;
const nativeKeyboardEvent = globalThis.KeyboardEvent;

interface RequestLog {
  url: string;
  body: string | null;
}

let container: HTMLElement | undefined;
let draft: { value: string };
let requests: RequestLog[];

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  installDomGlobals(win);
  (globalThis as unknown as Record<string, unknown>).KeyboardEvent = win.KeyboardEvent;
});

beforeEach(() => {
  requests = [];
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    requests.push({ url, body: typeof init?.body === 'string' ? init.body : null });
    if (url.endsWith('/predict-word')) {
      return Promise.resolve(new Response(JSON.stringify({ suffix: 'ing' }), { status: 200 }));
    }
    return Promise.resolve(new Response(JSON.stringify({ success: true }), { status: 200 }));
  }) as unknown as typeof fetch;
  jest.useFakeTimers();
  draft = { value: '' };
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = undefined;
  jest.useRealTimers();
});

afterAll(() => {
  globalThis.fetch = nativeFetch;
  if (nativeKeyboardEvent === undefined) delete (globalThis as unknown as Record<string, unknown>).KeyboardEvent;
  else globalThis.KeyboardEvent = nativeKeyboardEvent;
  restoreDomGlobals();
});

function mount(value: string): HTMLTextAreaElement {
  function Probe() {
    const [current, setCurrent] = useState(value);
    draft.value = current;
    return h(ComposerTextarea, {
      value: current,
      onChange: setCurrent,
      onSend: () => {},
      sessionId: 'session-1',
      enablePicker: false,
    });
  }
  container = document.body.appendChild(document.createElement('div'));
  act(() => {
    render(h(Probe, null), container!);
  });
  const textarea = container.querySelector('textarea');
  if (!textarea) throw new Error('the composer rendered no textarea');
  act(() => textarea.focus());
  return textarea as HTMLTextAreaElement;
}

async function settle(ms = WORD_PREDICTION_DEBOUNCE_MS + 10): Promise<void> {
  await act(async () => {
    jest.advanceTimersByTime(ms);
    for (let turn = 0; turn < 6; turn++) await Promise.resolve();
  });
}

function feedback(): RequestLog | undefined {
  return requests.find((request) => request.url.endsWith('/predict-word/feedback'));
}

describe('ComposerTextarea word prediction', () => {
  test('paints the debounced suffix and Tab accepts it', async () => {
    const textarea = mount('fix');
    await settle();

    const ghost = container?.querySelector('[data-testid="composer-ghost"]');
    expect(ghost?.textContent).toBe('ing');
    expect(requests.some((request) => request.url.endsWith('/predict-word'))).toBe(true);

    act(() => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    });
    await settle(0);

    expect(draft.value).toBe('fixing ');
    expect(textarea.value).toBe('fixing ');
    expect(textarea.selectionStart).toBe(7);
    expect(feedback()?.body && JSON.parse(feedback()!.body!)).toMatchObject({
      text: 'fix',
      cursor: 3,
      suggestion: 'ing',
      accepted: true,
    });
  });

  test('a tap accepts the suffix for a touch composer', async () => {
    mount('fix');
    await settle();

    const ghost = container?.querySelector('[data-testid="composer-ghost"]');
    if (!ghost) throw new Error('the composer rendered no ghost');
    act(() => {
      ghost.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    });
    await settle(0);

    expect(draft.value).toBe('fixing ');
  });

  test('Right accepts the word without the trailing space', async () => {
    const textarea = mount('fix');
    await settle();
    expect(container?.querySelector('[data-testid="composer-ghost"]')).not.toBeNull();

    act(() => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    });
    await settle(0);

    expect(draft.value).toBe('fixing');
    expect(textarea.selectionStart).toBe(6);
  });

  test('a space typed after Tab takes the provisional space’s place', async () => {
    const textarea = mount('fix');
    await settle();
    act(() => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    });
    await settle(0);
    expect(draft.value).toBe('fixing ');

    act(() => {
      textarea.value = 'fixing  ';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle(0);

    expect(draft.value).toBe('fixing ');
    expect(textarea.selectionStart).toBe(7);
  });

  test('typing past a shown suffix reports it as unaccepted', async () => {
    const textarea = mount('fix');
    await settle();
    expect(container?.querySelector('[data-testid="composer-ghost"]')).not.toBeNull();

    act(() => {
      textarea.value = 'fix ';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle(0);

    expect(draft.value).toBe('fix ');
    expect(JSON.parse(feedback()!.body!)).toMatchObject({ suggestion: 'ing', accepted: false });
  });
});
