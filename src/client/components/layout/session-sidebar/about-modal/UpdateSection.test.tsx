/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The About card's check controls also re-read the harness version rows.
 *
 * Before this, "Check again" only asked `/api/updates/check` (Kabmo and omp)
 * while the harness table stayed on its cached rows, so a new harness version
 * never appeared without reopening the dialog after the cache expired.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import { UpdateSection } from '@/client/components/layout/session-sidebar/about-modal/UpdateSection';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { UseUpdatesResult } from '@/client/hooks/ui/updates';

let container: HTMLElement;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
});

afterAll(() => {
  restoreDomGlobals();
});

function updates(overrides: Partial<UseUpdatesResult> = {}): UseUpdatesResult {
  return {
    info: null,
    checking: false,
    applying: null,
    progress: null,
    error: null,
    hasUpdate: false,
    check: async () => null,
    apply: async () => null,
    ...overrides,
  };
}

function mount(props: Parameters<typeof UpdateSection>[0]): HTMLElement {
  act(() => {
    render(h(UpdateSection, props), container);
  });
  return container;
}

describe('UpdateSection harness check', () => {
  test('the initial Check for updates button reloads the harness rows too', () => {
    let checked = 0;
    let harnessChecks = 0;
    const el = mount({
      updates: updates({ check: async () => { checked += 1; return null; } }),
      onCheckHarnesses: () => { harnessChecks += 1; },
    });
    const button = Array.from(el.querySelectorAll('button')).find(
      (node) => node.textContent?.includes('Check for updates'),
    );
    act(() => button?.click());
    expect(checked).toBe(1);
    expect(harnessChecks).toBe(1);
  });

  test('Check again after a check also reloads the harness rows', () => {
    let checked = 0;
    let harnessChecks = 0;
    const info: NonNullable<UseUpdatesResult['info']> = {
      kabmo: { current: '1.0.0', latest: '1.0.0', updateAvailable: false, installed: true, error: null },
      omp: { current: null, latest: null, updateAvailable: false, installed: false, error: null },
      checkedAt: '2026-12-17T00:00:00.000Z',
    };
    const el = mount({
      updates: updates({ info, check: async () => { checked += 1; return null; } }),
      onCheckHarnesses: () => { harnessChecks += 1; },
    });
    const button = Array.from(el.querySelectorAll('button')).find(
      (node) => node.textContent?.includes('Check again'),
    );
    act(() => button?.click());
    expect(checked).toBe(1);
    expect(harnessChecks).toBe(1);
  });
});
