/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The `modern` row: the same facts, the same names, the same contract.
 *
 * The style setting only swaps CHROME, so a row that loses an accessible name,
 * a testid or a status label when it moves from `SessionItem` to `SessionRow`
 * would break every browser spec and every screen-reader query without breaking
 * the build. These assertions are the seam that keeps the two rows
 * interchangeable, and each one names something a spec or a user relies on:
 *
 * - `data-testid="session-item"` scopes a list query;
 * - `aria-label="Session actions"` is how a row's menu is found by role;
 * - the run/blocked/held cues keep their `role="status"` labels;
 * - the trailing slot keeps the age readable at rest and the trigger reachable
 *   by keyboard (opacity only — never `display: none`).
 *
 * Rendered with `h()` (no JSX) against happy-dom, following
 * `session-sidebar/SessionItem.test.ts`.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import { SessionRow } from '@/client/components/common/session-row';
import type { SessionRowProps } from '@/client/components/common/session-row';
import { setSessionRenaming } from '@/client/hooks/workspace/renaming-sessions';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'HTMLInputElement', 'Event', 'MouseEvent', 'KeyboardEvent'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};

let container: HTMLElement;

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

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  setSessionRenaming('s1', false);
});

async function mount(overrides: Partial<SessionRowProps> = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(h(SessionRow, { sessionId: 's1', title: 'hello world', ...overrides }), container);
  });
  return container;
}

describe('modern session row', () => {
  test('keeps the testid and the session id every list query scopes on', async () => {
    const el = await mount();
    const row = el.querySelector('[data-testid="session-item"]');
    expect(row).not.toBeNull();
    expect(row?.getAttribute('data-session-id')).toBe('s1');
  });

  test('capitalises the title the way both shipped rows do', async () => {
    const el = await mount({ title: 'hello world' });
    expect(el.textContent).toContain('Hello world');
  });

  test('a live run keeps a labelled status cue', async () => {
    const el = await mount({ status: 'stream' });
    expect(el.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe('Running');
  });

  test('an agent blocked on a question is announced before any run cue', async () => {
    const el = await mount({ status: 'stream', awaitingInput: true });
    // The blocked cue is a pulse, not a spinner, and it carries no status role —
    // the desktop row has always drawn it that way; what must not change is that
    // it REPLACES the spinner rather than sitting beside it.
    expect(el.querySelector('[role="status"]')).toBeNull();
    expect(el.querySelector('.animate-pulse')).not.toBeNull();
  });

  test('a held prompt says what it is waiting for', async () => {
    const el = await mount({ waitingFor: { title: 'other chat' } });
    expect(el.textContent).toContain('waiting for other chat');
    expect(el.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe('Waiting for other chat');
  });

  test('an in-flight rename answers the click that is still pending', async () => {
    setSessionRenaming('s1', true);
    const el = await mount();
    expect(el.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe('Generating a name…');
  });

  test('a leaf child fills its empty slot with the child mark', async () => {
    const el = await mount({ isChild: true });
    expect(el.querySelector('[data-testid="child-indicator"] svg')).not.toBeNull();
  });

  test('a child with a branch keeps the chevron, not the mark', async () => {
    const el = await mount({ isChild: true, expandable: true, onToggleExpand: () => {} });
    expect(el.querySelector('[data-testid="child-indicator"]')).toBeNull();
    expect(el.querySelector('button[aria-expanded]')).not.toBeNull();
  });

  /**
   * The phone's branch disclosure shares the LEADING 16px slot with the status
   * cue: it is pinned there whenever that slot has nothing to report, and a
   * spinner/question/hourglass takes the slot only while it must. This is what
   * stops an idle row reserving a trailing column for a control the folder
   * header already draws at the left of its actions.
   */
  test('an idle touch row pins the branch chevron in the leading status slot', async () => {
    const el = await mount({ density: 'touch', expandable: true, onRename: () => {}, timeAgo: '5m', onToggleExpand: () => {} });
    const row = el.querySelector('[data-testid="session-item"]') as HTMLElement;
    const toggle = el.querySelector('[aria-label="Expand sessions and subagents"]') as HTMLElement;
    expect(toggle).not.toBeNull();
    // ONE disclosure: the trailing rail does not draw a duplicate.
    expect(el.querySelectorAll('[aria-label*="sessions and subagents"]')).toHaveLength(1);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    // The leading slot is the row's first element; the trailing slot keeps its
    // reserved column so the age still lines up with the folder's `＋`.
    expect(row.firstElementChild?.contains(toggle)).toBe(true);
    const trailing = row.lastElementChild as HTMLElement;
    expect(trailing.querySelector('[aria-label="Session actions"]')).not.toBeNull();
    expect((trailing.previousElementSibling as HTMLElement).getAttribute('aria-hidden')).toBe('true');
  });

  test('a running touch row moves the branch chevron to the trailing rail', async () => {
    const el = await mount({ density: 'touch', status: 'stream', expandable: true, onRename: () => {}, timeAgo: '5m', onToggleExpand: () => {} });
    const row = el.querySelector('[data-testid="session-item"]') as HTMLElement;
    const toggle = el.querySelector('[aria-label="Expand sessions and subagents"]') as HTMLElement;
    // The spinner still reports the run, and the chevron is still on screen.
    expect(el.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe('Running');
    expect(toggle).not.toBeNull();
    expect(toggle.className).not.toContain('opacity-0');
    // Not in the leading slot: the spinner owns it, so the disclosure sits
    // immediately before the age and actions in the header's rail.
    expect(row.firstElementChild?.contains(toggle)).toBe(false);
    const trailing = toggle.nextElementSibling as HTMLElement;
    expect(trailing.querySelector('[aria-label="Session actions"]')).not.toBeNull();
    expect(trailing.textContent).toContain('5m');
  });

  /**
   * The trailing rail is one fact shared with `WorkspaceHeader` on touch: a
   * 28px control, 2px apart, in the order chevron · ＋/age · ⋯. If either file
   * states its own gap, the three columns drift.
   */
  test('a running touch row puts its chevron in the header\'s leftmost rail column', async () => {
    const el = await mount({ density: 'touch', status: 'stream', expandable: true, onRename: () => {}, timeAgo: '5m', onToggleExpand: () => {} });
    const toggle = el.querySelector('[aria-label="Expand sessions and subagents"]') as HTMLElement;
    expect(toggle.className).toContain('h-7');
    expect(toggle.className).toContain('w-7');
    const trailing = toggle.nextElementSibling as HTMLElement;
    // The 2px gap lives on the age slot, and its minimum width is the `＋` box.
    expect(trailing.className).toContain('ml-0.5');
    const age = trailing.querySelector('span.font-mono') as HTMLElement;
    expect(age.className).toContain('min-w-7');
    expect(age.className).toContain('text-right');
  });

  test('a leaf touch row reserves the chevron column for its age and actions', async () => {
    const el = await mount({ density: 'touch', onRename: () => {}, timeAgo: '5m' });
    const row = el.querySelector('[data-testid="session-item"]') as HTMLElement;
    const trailing = row.lastElementChild as HTMLElement;
    const spacer = trailing.previousElementSibling as HTMLElement;
    expect(spacer.getAttribute('aria-hidden')).toBe('true');
    expect(spacer.className).toContain('w-7');
    // The 2px gap belongs to the age slot, not the reserved column.
    expect(spacer.className).not.toContain('ml-0.5');
  });

  test('a touch row toggles the branch without selecting the session', async () => {
    const onToggleExpand = vi.fn();
    const onClick = vi.fn();
    const el = await mount({ density: 'touch', expandable: true, isExpanded: true, onToggleExpand, onClick });
    const toggle = el.querySelector('[aria-label="Collapse sessions and subagents"]') as HTMLElement;
    await act(async () => {
      toggle.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onToggleExpand).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
  });

  test('the actions trigger is drawn and named, and is not hidden from the keyboard', async () => {
    const el = await mount({ onRename: () => {} });
    const trigger = el.querySelector('[aria-label="Session actions"]');
    expect(trigger).not.toBeNull();
    // Hidden by opacity, never by `hidden`/`display`, so Tab still reaches it.
    expect(trigger?.hasAttribute('hidden')).toBe(false);
    expect(trigger?.getAttribute('style') ?? '').not.toContain('display: none');
  });

  test('the trailing slot keeps the age at rest', async () => {
    const el = await mount({ timeAgo: '2m', onRename: () => {} });
    expect(el.textContent).toContain('2m');
  });

  test('the age carries the full timestamp as its hover tooltip', async () => {
    const el = await mount({ timeAgo: '3w', timeTitle: 'Wed, 12 Nov 2026, 02:30 PM', onRename: () => {} });
    const age = el.querySelector('[title="Wed, 12 Nov 2026, 02:30 PM"]');
    expect(age?.textContent).toBe('3w');
  });

  test('a dated age stays on one line and grows leftward from its right edge', async () => {
    // `12 Sep` is 36px at 10px mono. The old fixed `w-8` box (32px) wrapped it
    // into `12` / `Sep`; the age must never wrap, and it must grow past the
    // 22px `＋` column without moving the trigger after it.
    const el = await mount({ timeAgo: '12 Sep', onRename: () => {} });
    const age = el.querySelector('span.font-mono') as HTMLElement;
    expect(age.textContent).toBe('12 Sep');
    expect(age.className).toContain('whitespace-nowrap');
    expect(age.className).toContain('min-w-[22px]');
    expect(age.className).toContain('text-right');
    const rail = age.parentElement as HTMLElement;
    expect(rail.className.split(/\s+/)).not.toContain('w-8');
  });

  test('the age ends on the folder header\'s plus column, the dots on its options column', async () => {
    // The row's trailing rail mirrors `WorkspaceHeader`'s `＋ · ⋯` pair: the age
    // cell is the 22px plus box, the 2px cluster gap follows, then the trigger
    // box that shares the header `⋯` column. Registering the wrong order (or
    // right-aligning the age inside the trigger's own box) puts the age 20px
    // past the plus on a 400px panel — the reported misalignment.
    const el = await mount({ timeAgo: '1m 23s', onRename: () => {} });
    const age = el.querySelector('span.font-mono') as HTMLElement;
    const trigger = el.querySelector('[aria-label="Session actions"]') as HTMLElement;
    const rail = age.parentElement as HTMLElement;
    expect(rail.className).toContain('gap-0.5');
    expect(rail.className).toContain('h-4');
    expect(age.nextElementSibling).toBe(trigger);
    expect(rail.lastElementChild).toBe(trigger);
    // The 22px hit area stays out of the row's 30px height.
    expect(trigger.className).toContain('-my-1');
  });

  test('batch mode swaps the status slot for the checkbox', async () => {
    const el = await mount({ selectable: true, selected: true, status: 'stream', density: 'touch', expandable: true, onToggleExpand: () => {} });
    expect(el.querySelector('input[type="checkbox"]')).not.toBeNull();
    // The run cue, the branch chevron and the checkbox are never drawn
    // together: in this mode the row is a choice.
    expect(el.querySelector('[role="status"]')).toBeNull();
    expect(el.querySelector('[aria-label*="sessions and subagents"]')).toBeNull();
    expect(el.querySelector('[data-testid="session-item"]')?.getAttribute('data-selected')).toBe('true');
  });

  test('the touch density draws the trigger without a hover reveal', async () => {
    const el = await mount({ density: 'touch', onRename: () => {}, timeAgo: '5m' });
    const trigger = el.querySelector('[aria-label="Session actions"]');
    expect(trigger?.className ?? '').not.toContain('opacity-0');
    expect(el.textContent).toContain('5m');
  });

  test('the touch row is as tall as the folder header, and can still grow', async () => {
    const el = await mount({ density: 'touch', onRename: () => {} });
    const row = el.querySelector('[data-testid="session-item"]');
    // 2px of padding around the 28px trailing action box = the header's `h-8`.
    expect(row?.className).toContain('py-0.5');
    // Padding, never a fixed height: a held prompt or a worktree badge adds a
    // line, and `h-8` would clip it.
    expect(row?.className ?? '').not.toMatch(/\bh-8\b/);
  });

  test('a row with nothing to offer draws no menu trigger', async () => {
    const el = await mount();
    expect(el.querySelector('[aria-label="Session actions"]')).toBeNull();
  });

  test('a live run counts from the server start, once per second', async () => {
    vi.useFakeTimers();
    try {
      const el = await mount({ status: 'stream', timeAgo: 'now', runStartedAt: Date.now() - 5_000 });
      const clock = () => el.querySelector('[role="timer"]');
      expect(clock()?.textContent).toBe('5s');
      expect(clock()?.getAttribute('aria-label')).toBe('Running for 5s');
      // The age is replaced, not shown beside the clock: one slot, one reading.
      expect(el.textContent).not.toContain('now');

      await act(async () => {
        vi.advanceTimersByTime(1_000);
      });
      expect(clock()?.textContent).toBe('6s');
    } finally {
      vi.useRealTimers();
    }
  });

  test('the age returns when the run is over', async () => {
    const el = await mount({ status: 'finish', timeAgo: '5m' });
    expect(el.querySelector('[role="timer"]')).toBeNull();
    expect(el.textContent).toContain('5m');
  });
});

/**
 * The row the menu belongs to must say so. The menu is portaled to `body`, so
 * without a cue on the row the user has to remember which `⋯` they pressed —
 * and on a list of identically-titled chats that is the whole question.
 */
describe('modern session row menu cue', () => {
  test('opening the actions menu marks the row it belongs to', async () => {
    const el = await mount({ onRename: () => {} });
    const row = el.querySelector('[data-testid="session-item"]') as HTMLElement;
    expect(row.getAttribute('data-menu-open')).toBeNull();

    const trigger = el.querySelector('[aria-label="Session actions"]') as HTMLElement;
    await act(async () => {
      trigger.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(row.getAttribute('data-menu-open')).toBe('true');
    // The same tint batch selection uses: the ring is what survives a palette
    // where `bg-ink/10` is nearly invisible.
    expect(row.className).toContain('ring-1');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });
});
