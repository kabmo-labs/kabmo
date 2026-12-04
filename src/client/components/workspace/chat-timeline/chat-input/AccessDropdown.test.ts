/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The access chip's copy follows the HARNESS, because the same three tiers mean
 * different things on the two transports: omp's tier IS the approval gate,
 * while an ACP agent decides which calls it asks about and Kabmo's tier only
 * answers those requests. The omp copy also promises `tools.restrictedFolders`
 * behaviour, which does not exist on another agent.
 */

import { afterAll, afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { AccessDropdown } from '@/client/components/workspace/chat-timeline/chat-input/AccessDropdown';
import type { SessionModeState } from '@kabmo-labs/kabmo-harness/session-modes';
import type { ApprovalMode } from '@kabmo-labs/kabmo-omp/access-mode';
import { OVERLAY_EXIT_MS } from '@/shared/lib/ui/motion';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement | undefined;

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = undefined;
  restoreDomGlobals();
  jest.useRealTimers();
});

afterAll(() => restoreDomGlobals());

async function open(
  harness?: string,
  iconOnly?: boolean,
  extra: { ladder?: SessionModeState; value?: ApprovalMode; onSelect?: () => void; onSelectLadder?: (value: string) => void } = {},
): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(
      h(AccessDropdown, {
        value: extra.value ?? 'always-ask',
        onSelect: extra.onSelect ?? (() => {}),
        ...(harness ? { harness } : {}),
        ...(iconOnly ? { iconOnly } : {}),
        ...(extra.ladder ? { ladder: extra.ladder } : {}),
        ...(extra.onSelectLadder ? { onSelectLadder: extra.onSelectLadder } : {}),
      }),
      container!,
    );
  });
  const trigger = container.querySelector('button') as HTMLButtonElement;
  await act(async () => { trigger.click(); });
  return container;
}

describe('AccessDropdown label', () => {
  /**
   * The chip's label follows the COMPOSER's measured width, never the window's.
   *
   * `hidden lg:inline` read the viewport, so a 1440px window kept the label on
   * inside a 366px card (the chat column beside the editor and the right panel)
   * and wrapped the chip to two lines — measured, `Always ask` at h=40 against
   * the row's 24px controls. The `@[420px]` container query that replaced it
   * turned the label on at a width where the row still had no room, so the flag
   * comes from `useComposerNarrow` — the same verdict that decides whether
   * Plan/Goal render in this row at all.
   */
  test('drops its words when the composer is too narrow for labels', async () => {
    const el = await open('omp-rpc', true);
    // The OPEN list still names every tier; only the trigger drops its label.
    const trigger = el.querySelector('button') as HTMLButtonElement;
    expect(trigger.textContent).not.toContain('Always ask');
    expect(trigger.querySelector('span')).toBeNull();
  });

  test('keeps a single line of words while there is room', async () => {
    const el = await open('omp-rpc');
    const label = [...el.querySelectorAll('span')].find((span) => span.textContent === 'Always ask');
    expect(label).toBeDefined();
    expect(label?.className).toContain('whitespace-nowrap');
    expect(label?.className).not.toMatch(/(^|\s)(sm|md|lg|xl):/);
  });
});

describe('AccessDropdown copy', () => {
  test('omp keeps the restricted-folder promise', async () => {
    await open('omp-rpc');
    const yolo = document.body.querySelector('[title*="restricted folder"]');
    expect(yolo).not.toBeNull();
    // omp's tier is the gate, so there is nothing to disclaim.
    expect(document.body.textContent).not.toContain('decides which calls it asks about');
  });

  test('an ACP agent without an access ladder gets the answer-policy wording', async () => {
    await open('opencode');
    expect(document.body.textContent).toContain('decides which calls it asks about');
    // The omp-only rule must not be promised on a transport that has no such gate.
    expect(document.body.querySelector('[title*="restricted folder"]')).toBeNull();
    expect(document.body.querySelector('[title*="Every approval the agent asks for"]')).not.toBeNull();
  });
});

const CLAUDE_LADDER: SessionModeState = {
  currentValue: 'default',
  values: [
    { value: 'default', name: 'Manual' },
    { value: 'acceptEdits', name: 'Accept edits' },
    { value: 'plan', name: 'Plan' },
    { value: 'auto', name: 'Auto' },
    { value: 'bypassPermissions', name: 'Bypass permissions' },
  ],
};

describe('AccessDropdown with the agent’s own access ladder', () => {
  test('names the agent’s current mode and never shows Kabmo’s tiers', async () => {
    await open('claude', false, { ladder: CLAUDE_LADDER, onSelectLadder: () => {} });
    const trigger = container!.querySelector('button') as HTMLButtonElement;
    expect(trigger.getAttribute('aria-label')).toBe('Access control: Manual');
    expect(trigger.textContent).toContain('Manual');

    const rows = [...document.body.querySelectorAll('[role="option"]')];
    expect(rows.map((row) => row.textContent)).toEqual([
      'Manual',
      'Accept edits',
      'Plan',
      'Auto',
      'Bypass permissions',
    ]);
    // The two controls that contradicted each other are never on screen together.
    expect(document.body.textContent).not.toContain('Always ask');
    expect(document.body.textContent).not.toContain('Full bypass');
    expect(document.body.textContent).toContain('This agent’s own access modes');
  });

  test('a pick moves the agent mode, not Kabmo’s tier', async () => {
    jest.useFakeTimers();
    const picks: string[] = [];
    let tiers = 0;
    await open('claude', false, {
      ladder: CLAUDE_LADDER,
      onSelect: () => { tiers += 1; },
      onSelectLadder: (value) => picks.push(value),
    });
    const bypass = [...document.body.querySelectorAll('[role="option"]')]
      .find((row) => row.textContent === 'Bypass permissions') as HTMLButtonElement;
    await act(async () => { bypass.click(); });
    expect(picks).toEqual(['bypassPermissions']);
    expect(tiers).toBe(0);
    // The list is LEAVING, not gone; the presence timer removes it after the fade.
    act(() => {
      jest.advanceTimersByTime(OVERLAY_EXIT_MS);
    });
    expect(document.body.querySelector('[role="listbox"]')).toBeNull();
  });

  test('each ladder row carries the glyph for its access tier', async () => {
    await open('claude', false, { ladder: CLAUDE_LADDER, onSelectLadder: () => {} });
    const rows = [...document.body.querySelectorAll('[role="option"]')];
    expect(rows.map((row) => row.querySelector('[data-mode-icon]')?.getAttribute('data-mode-icon'))).toEqual([
      'ask',
      'edit',
      'plan',
      'auto',
      'bypass',
    ]);
  });
});

describe('AccessDropdown glyph on a narrow composer', () => {
  test('the icon-only chip shows the current agent mode, not a static lock', async () => {
    await open('claude', true, {
      ladder: { ...CLAUDE_LADDER, currentValue: 'bypassPermissions' },
      onSelectLadder: () => {},
    });
    const trigger = container!.querySelector('button') as HTMLButtonElement;
    expect(trigger.querySelector('[data-mode-icon="bypass"]')).not.toBeNull();
    expect(trigger.textContent).not.toContain('Bypass permissions');
  });

  test('the Kabmo tiers swap glyph with the tier', async () => {
    await open('omp-rpc', true, { value: 'write' });
    const trigger = container!.querySelector('button') as HTMLButtonElement;
    expect(trigger.querySelector('[data-mode-icon="edit"]')).not.toBeNull();
  });

  test('the full-bypass tier reads as the bypass glyph', async () => {
    await open('omp-rpc', true, { value: 'yolo' });
    const trigger = container!.querySelector('button') as HTMLButtonElement;
    expect(trigger.querySelector('[data-mode-icon="bypass"]')).not.toBeNull();
  });
});
