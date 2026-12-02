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

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { AccessDropdown } from '@/client/components/workspace/chat-timeline/chat-input/AccessDropdown';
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
});

afterAll(() => restoreDomGlobals());

async function open(harness?: string, iconOnly?: boolean): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(
      h(AccessDropdown, {
        value: 'always-ask',
        onSelect: () => {},
        ...(harness ? { harness } : {}),
        ...(iconOnly ? { iconOnly } : {}),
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

  test('another agent gets the answer-policy wording and the disclaimer', async () => {
    await open('claude');
    expect(document.body.textContent).toContain('decides which calls it asks about');
    // The omp-only rule must not be promised on a transport that has no such gate.
    expect(document.body.querySelector('[title*="restricted folder"]')).toBeNull();
    expect(document.body.querySelector('[title*="Every approval the agent asks for"]')).not.toBeNull();
  });
});
