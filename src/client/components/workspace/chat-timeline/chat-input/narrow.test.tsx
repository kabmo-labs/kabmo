/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The desktop composer with no room for its toolbar labels.
 *
 * The card is wider than the window can say: the chat column is draggable and
 * the right panel takes its own share, so a 1440px desktop can hold a 360px
 * composer. Measured at a 521px card, the `@[420px]` container queries turned
 * every label on at a width where the row could not hold them: the model chip
 * squeezed to 41px and `kenari` painted over the thinking chip beside it.
 *
 * These pin the replacement — the card's measured width, not a CSS query, picks
 * the PHONE arrangement. Narrow: icon-only chips and Plan/Goal in the attachment
 * row. Wide: labels in the toolbar and no Plan/Goal above the draft. One
 * verdict, so the two rows cannot disagree about the same card.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ChatInput } from '@/client/components/workspace/chat-timeline/chat-input';
import type { ComposerModes } from '@/client/components/workspace/chat-timeline/chat-input/modes-props';
import { delay } from '@/client/hooks/chat/composer/file-reads';
import { restoreRealtime, silenceRealtime } from '@/test-support/silent-socket';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
const nativeResizeObserver = (globalThis as unknown as Record<string, unknown>).ResizeObserver;

class FakeResizeObserver {
  static latest: FakeResizeObserver | null = null;
  disconnected = false;
  constructor(private readonly callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
    FakeResizeObserver.latest = this;
  }
  observe() {}
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  fire(width: number) {
    this.callback([{ contentRect: { width } }]);
  }
}

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
  target.ResizeObserver = FakeResizeObserver;
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (nativeGlobals[key] === undefined) delete target[key];
    else target[key] = nativeGlobals[key];
  }
  if (nativeResizeObserver === undefined) delete target.ResizeObserver;
  else target.ResizeObserver = nativeResizeObserver;
});

let container: HTMLElement | null = null;

beforeEach(() => {
  silenceRealtime();
  FakeResizeObserver.latest = null;
});

afterEach(async () => {
  const host = container;
  if (host) {
    await act(async () => { render(null, host); });
    host.remove();
  }
  container = null;
  restoreRealtime();
  await delay(50);
});

function modes(): ComposerModes {
  return {
    plan: false,
    goal: false,
    goalOpen: false,
    goalRecord: null,
    goalContinuation: null,
    goalEvaluating: false,
    goalArm: null,
    disarmGoal: () => {},
    pending: false,
    planAvailable: true,
    goalAvailable: true,
    error: null,
    clearError: () => {},
    onTogglePlan: () => {},
    onGoalAction: async () => ({ ok: true }),
  };
}

async function mount(): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    render(
      h(ChatInput, {
        value: '',
        onChange: () => {},
        onSend: () => {},
        isGenerating: false,
        composerModelRef: { current: null },
        variant: 'desktop',
        sessionId: 'composer-narrow-test',
        accessMode: 'yolo',
        onAccessModeChange: () => {},
        modes: modes(),
      }),
      host,
    );
  });
  container = host;
  return host;
}

const toolbar = (el: HTMLElement) => el.querySelector('.composer-toolbar-row') as HTMLElement;
const attachRow = (el: HTMLElement) => el.querySelector('.composer-attach-row') as HTMLElement;

async function mountPhone(options: { isGenerating?: boolean; onStop?: () => void; shrinkWhileReading?: boolean } = {}): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    render(
      h(ChatInput, {
        value: '',
        onChange: () => {},
        onSend: () => {},
        isGenerating: options.isGenerating ?? false,
        ...(options.onStop ? { onStop: options.onStop } : {}),
        shrinkWhileReading: options.shrinkWhileReading ?? false,
        composerModelRef: { current: null },
        variant: 'mobile',
        sessionId: 'composer-narrow-test',
        accessMode: 'yolo',
        onAccessModeChange: () => {},
        modes: modes(),
        expandable: true,
      }),
      host,
    );
  });
  container = host;
  return host;
}

describe('composer narrow mode', () => {
  test('a narrow desktop card drops the toolbar labels and moves Plan/Goal up', async () => {
    const el = await mount();
    expect(toolbar(el).textContent).toContain('Full bypass');

    await act(async () => { FakeResizeObserver.latest!.fire(360); });

    expect(toolbar(el).textContent).not.toContain('Full bypass');
    expect(toolbar(el).textContent).not.toContain('Plan');
    expect(toolbar(el).textContent).not.toContain('Goal');
    // The toggles are still offered — in the row that wraps.
    expect(attachRow(el).querySelector('[aria-label="Enter plan mode"]')).not.toBeNull();
    expect(attachRow(el).querySelector('[aria-label="Set a goal"]')).not.toBeNull();
  });

  test('a card with room keeps the desktop arrangement when it widens back', async () => {
    const el = await mount();
    await act(async () => { FakeResizeObserver.latest!.fire(360); });
    await act(async () => { FakeResizeObserver.latest!.fire(900); });

    expect(toolbar(el).textContent).toContain('Full bypass');
    expect(attachRow(el).querySelector('[aria-label="Enter plan mode"]')).toBeNull();
    const modesInToolbar = toolbar(el).querySelector('[aria-label="Enter plan mode"]');
    expect(modesInToolbar).not.toBeNull();
  });

  test('a phone composer is already narrow and never waits for a measurement', async () => {
    const host = await mountPhone();
    expect(toolbar(host).textContent).not.toContain('Full bypass');
    expect(attachRow(host).querySelector('[aria-label="Enter plan mode"]')).not.toBeNull();
  });

  test('puts the phone mic in the toolbar, not beside the draft', async () => {
    const media = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: async () => { throw new Error('unused'); } },
    });
    try {
      const host = await mountPhone();
      const mic = host.querySelector('button[title^="Voice input"]') as HTMLButtonElement;
      const send = host.querySelector('[aria-label="Send message"]') as HTMLButtonElement;
      const draft = host.querySelector('[data-testid="composer-input"]') as HTMLTextAreaElement;

      expect(mic).not.toBeNull();
      expect(toolbar(host).contains(mic)).toBe(true);
      // No longer the draft's cell-mate: the mic moved into the toolbar row.
      expect(mic.parentElement?.contains(draft)).toBe(false);
      // Send is the control it now sits beside.
      expect(mic.parentElement).toBe(send.parentElement);
    } finally {
      if (media) Object.defineProperty(navigator, 'mediaDevices', media);
      else delete (navigator as unknown as Record<string, unknown>).mediaDevices;
    }
  });

  test('swaps Stop into the toolbar corner and Send beside the draft while a run is in flight', async () => {
    const host = await mountPhone({ isGenerating: true, onStop: () => {} });
    const stop = host.querySelector('button[title="Stop generation"]') as HTMLButtonElement;
    const draft = host.querySelector('[data-testid="composer-input"]') as HTMLTextAreaElement;
    const send = host.querySelector('[aria-label="Queue follow-up message"]') as HTMLButtonElement;

    expect(stop).not.toBeNull();
    expect(toolbar(host).contains(stop)).toBe(true);
    // Stop takes the toolbar's last control slot: the bottom-right corner.
    expect(stop.parentElement?.lastElementChild).toBe(stop);
    // Send no longer sits in the toolbar while Stop owns that corner.
    expect(toolbar(host).contains(send)).toBe(false);
    // Send takes the draft row's right slot, after the textarea.
    expect(send.parentElement?.contains(draft)).toBe(true);
    expect(draft.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('keeps queue Send in the toolbar when the compact card has no draft row', async () => {
    const host = await mountPhone({ isGenerating: true, onStop: () => {}, shrinkWhileReading: true });
    const stop = host.querySelector('button[title="Stop generation"]') as HTMLButtonElement;
    const send = host.querySelector('[aria-label="Queue follow-up message"]') as HTMLButtonElement;
    expect(host.querySelector('[data-testid="composer-input"]')).toBeNull();
    expect(send).not.toBeNull();
    expect(toolbar(host).contains(send)).toBe(true);
    // Stop still owns the bottom-right corner, after Send.
    expect(send.parentElement).toBe(stop.parentElement);
    expect(send.compareDocumentPosition(stop) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(stop.parentElement?.lastElementChild).toBe(stop);
  });

  test('the stretched draft fills the card and the draft-row Send keeps its own bottom edge', async () => {
    const host = await mountPhone({ isGenerating: true, onStop: () => {} });
    await act(async () => {
      (host.querySelector('button[aria-label="Maximize composer"]') as HTMLButtonElement).click();
    });

    const draft = host.querySelector('[data-testid="composer-input"]') as HTMLTextAreaElement;
    const wrapper = draft.parentElement as HTMLElement;
    const row = wrapper.parentElement as HTMLElement;
    // The stretched card's leftover height arrives through this row. Aligning
    // its members to the END sized the wrapper to its content instead, and
    // `h-full` on the textarea then resolved against an auto-height parent —
    // the full-screen phone composer kept the docked 68px box (measured on a
    // Pixel 7: 68px draft inside a 915px card).
    expect(row.classList.contains('items-end')).toBe(false);
    expect(wrapper.classList.contains('flex-1')).toBe(true);
    expect(wrapper.classList.contains('min-h-0')).toBe(true);
    expect(draft.classList.contains('h-full')).toBe(true);
    // What keeps the draft-row Send at the bottom now that the row stretches:
    // its own alignment, not the row's.
    const send = host.querySelector('[aria-label="Queue follow-up message"]') as HTMLElement;
    expect(send.classList.contains('self-end')).toBe(true);
  });

  test('the stretch, send and mic controls share one box', async () => {
    const media = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: async () => { throw new Error('unused'); } },
    });
    try {
      const host = await mountPhone();
      // happy-dom has no layout, so the assertion is on the box the three
      // controls take from `actionBox`: the defect was the stretch control's
      // 22px `p-1` box sitting 5px inside the 32px Send/mic column.
      const boxOf = (selector: string) => {
        const el = host.querySelector(selector) as HTMLElement;
        return ['w-7', 'w-8', 'h-7', 'h-8'].filter((cls) => el.classList.contains(cls)).sort().join(' ');
      };
      const expand = boxOf('[aria-label="Maximize composer"]');
      const send = boxOf('[aria-label="Send message"]');
      const mic = boxOf('button[title^="Voice input"]');
      expect(expand).toBe('h-8 w-8');
      expect(mic).toBe(expand);
      expect(send).toBe(expand);
    } finally {
      if (media) Object.defineProperty(navigator, 'mediaDevices', media);
      else delete (navigator as unknown as Record<string, unknown>).mediaDevices;
    }
  });
});
