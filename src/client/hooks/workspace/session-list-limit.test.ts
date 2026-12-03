/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The page size reaches an already-mounted list through an event, not through
 * `appSettings` (a boot-time prop). These cases pin the two halves: the writer
 * announces a CLAMPED count, and the hook follows it without a reload.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import {
  applySessionListLimit,
  currentSessionListLimit,
  SESSION_LIST_LIMIT_CHANGED_EVENT,
  useSessionListLimit,
} from '@/client/hooks/workspace/session-list-limit';
import { primeKabmoSettings } from '@/shared/lib/settings/client';
import { DEFAULT_SESSION_LIST_LIMIT } from '@/shared/lib/workspace/session-list-limit';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement | null = null;
let seen: number | null = null;

function Probe() {
  seen = useSessionListLimit();
  return h('span', null, String(seen));
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = null;
  seen = null;
});

afterAll(() => {
  restoreDomGlobals();
});

describe('session list limit', () => {
  test('reads the stored count, and the shipped count when it is absent', () => {
    primeKabmoSettings({ sidebarSessionLimit: 25 });
    expect(currentSessionListLimit()).toBe(25);

    primeKabmoSettings({});
    expect(currentSessionListLimit()).toBe(DEFAULT_SESSION_LIST_LIMIT);
  });

  test('announces the resolved count so a stored out-of-range value cannot leak', () => {
    const received: unknown[] = [];
    window.addEventListener(SESSION_LIST_LIMIT_CHANGED_EVENT, (event) =>
      received.push((event as CustomEvent).detail),
    );

    applySessionListLimit(30);
    applySessionListLimit(0);

    expect(received).toEqual([30, 1]);
  });

  test('a mounted list follows the announced count', () => {
    primeKabmoSettings({ sidebarSessionLimit: 10 });
    container = document.body.appendChild(document.createElement('div'));
    act(() => render(h(Probe, {}), container as HTMLElement));
    expect(seen).toBe(10);

    act(() => applySessionListLimit(40));
    expect(seen).toBe(40);
  });
});
