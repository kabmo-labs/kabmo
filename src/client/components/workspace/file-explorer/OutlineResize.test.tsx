/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Resizing the Files panel's outline vertically.
 *
 * Four properties, each a way the gesture can look right and be wrong:
 *
 * - **Dragging UP grows the pane, and only the release stores it.** The live
 *   height is a draft; a `pointermove` that wrote the session slot would queue a
 *   blob write per frame for a height the pointer has already left.
 * - **The ceiling is the PANEL's, not the viewport's.** Past
 *   `panelHeight - reserve` the drag stops, or a tall stored height squeezes
 *   the file tree to nothing in a short panel.
 * - **A cancelled gesture keeps the stored height.** `pointercancel` (and a
 *   click that never moves) must drop the preview instead of pinning it.
 * - **The divider is keyboard-resizable** and clamps at the same floor.
 *
 * Driven through real pointer events on the grip; the handlers are not called
 * directly.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { OutlineSection } from '@/client/components/workspace/file-explorer/OutlineSection';
import { SessionStateProvider } from '@/client/components/common/session-state-provider/index';
import { forgetSession, getSessionValue } from '@/shared/lib/workspace/session-state/store';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { publishEditorDocument, resetEditorDocument } from '@/client/lib/editor-document';
import {
  OUTLINE_DEFAULT_HEIGHT,
  OUTLINE_KEYBOARD_STEP,
  OUTLINE_MIN_HEIGHT,
} from '@/shared/lib/code/outline/resize';

const SESSION = 'outline-resize';
const nativeFetch = Bun.fetch;

let container: HTMLElement;
let owner: object;

const SOURCE = [
  'export interface Options {',
  '  flag: boolean;',
  '}',
  '',
  'export class Service {',
  '  start() {}',
  '}',
  '',
  'export const LIMIT = 10;',
].join('\n');

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
  }
  forgetSession(SESSION);
  resetEditorDocument();
  (globalThis as unknown as Record<string, unknown>).fetch = nativeFetch;
});

afterAll(() => {
  restoreDomGlobals();
});

async function mount(stored: Record<string, unknown> = {}, expand = true): Promise<void> {
  (globalThis as unknown as Record<string, unknown>).fetch = async () => {
    return new Response(JSON.stringify({ sessionId: SESSION, state: stored }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  owner = {};
  publishEditorDocument(owner, {
    path: 'src/service.ts',
    name: 'service.ts',
    content: SOURCE,
    language: 'typescript',
    state: 'ready',
    note: null,
    preview: false,
  });

  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(
      h(SessionStateProvider, {
        sessionId: SESSION,
        children: h(OutlineSection, {}),
      }),
      container,
    );
  });
  for (let i = 0; i < 10; i += 1) await act(async () => {});

  if (!expand) return;
  const toggle = container.querySelector('button[aria-controls]') as HTMLButtonElement;
  await act(async () => {
    toggle.click();
  });
  for (let i = 0; i < 10; i += 1) await act(async () => {});
}

function grip(): HTMLElement {
  const el = container.querySelector('[role="separator"]');
  if (!el) throw new Error('no outline resize grip rendered');
  return el as HTMLElement;
}

/** The scrolling body whose inline height is the resize result. */
function scroller(): HTMLElement {
  const el = container.querySelector('.section-reveal .scrollbar-overlay-container');
  if (!el) throw new Error('no outline scroller rendered');
  return el as HTMLElement;
}

/**
 * Drive the real pointer path: the grip receives the press, and the drag
 * listens on `window` for the rest so the pointer can leave the strip.
 */
async function pointer(
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  clientY: number,
): Promise<void> {
  await act(async () => {
    const target = type === 'pointerdown' ? grip() : window;
    target.dispatchEvent(new window.PointerEvent(type, { bubbles: true, button: 0, clientY }));
  });
  // The live height is coalesced to one per frame; let that frame run.
  await act(async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    setTimeout(resolve, 20);
    await promise;
  });
}

const storedHeight = () => getSessionValue<number>(SESSION, 'files.outlineHeight');

describe('the outline divider', () => {
  test('is present with the resize cursor before the section is opened', async () => {
    await mount({}, false);

    expect(container.querySelector('button[aria-controls]')?.getAttribute('aria-expanded')).toBe('false');
    expect(grip().className).toContain('cursor-row-resize');

    // The press opens the section first, then the gesture resizes it.
    await act(async () => {
      grip().dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true, button: 0, clientY: 500 }));
      grip().dispatchEvent(new window.PointerEvent('pointerup', { bubbles: true, button: 0, clientY: 500 }));
    });
    expect(container.querySelector('button[aria-controls]')?.getAttribute('aria-expanded')).toBe('true');
  });

  test('dragging up grows the pane and the release is the one store', async () => {
    await mount();

    expect(scroller().style.height).toBe(`${OUTLINE_DEFAULT_HEIGHT}px`);
    expect(grip().getAttribute('aria-orientation')).toBe('horizontal');
    expect(grip().getAttribute('aria-valuenow')).toBe(String(OUTLINE_DEFAULT_HEIGHT));

    // The panel has room for 700 - 200 = 500px of body.
    Object.defineProperty(container, 'clientHeight', { configurable: true, value: 700 });

    await pointer('pointerdown', 500);
    await pointer('pointermove', 400);
    expect(scroller().style.height).toBe('340px');
    expect(storedHeight()).toBeUndefined();

    await pointer('pointerup', 400);
    expect(storedHeight()).toBe(340);
  });

  test('stops at the panel ceiling instead of squeezing the tree away', async () => {
    await mount();
    Object.defineProperty(container, 'clientHeight', { configurable: true, value: 700 });

    await pointer('pointerdown', 500);
    await pointer('pointermove', -2000);
    await pointer('pointerup', -2000);

    expect(scroller().style.height).toBe('500px');
    expect(storedHeight()).toBe(500);
  });

  test('a cancelled gesture restores the stored height', async () => {
    await mount();

    await pointer('pointerdown', 500);
    await pointer('pointermove', 400);
    expect(scroller().style.height).toBe('340px');

    await pointer('pointercancel', 400);
    expect(scroller().style.height).toBe(`${OUTLINE_DEFAULT_HEIGHT}px`);
    expect(storedHeight()).toBeUndefined();
  });

  test('is keyboard-resizable and never goes below the floor', async () => {
    await mount();

    await act(async () => {
      grip().dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    });
    expect(storedHeight()).toBe(OUTLINE_DEFAULT_HEIGHT + OUTLINE_KEYBOARD_STEP);

    for (let i = 0; i < 20; i += 1) {
      await act(async () => {
        grip().dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      });
    }
    expect(storedHeight()).toBe(OUTLINE_MIN_HEIGHT);
    expect(scroller().style.height).toBe(`${OUTLINE_MIN_HEIGHT}px`);
  });
});
