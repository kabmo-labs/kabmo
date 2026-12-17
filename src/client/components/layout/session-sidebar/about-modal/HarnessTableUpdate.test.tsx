/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Update reporting for harnesses Kabmo does not install from npm.
 *
 * A `self` CLI can now report its known latest and offer its vendor updater; a
 * vendor-managed (`own`) harness reports the newer version but offers no press,
 * because the update route refuses to replace a binary it did not install.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { render } from 'preact';

import {
  harnessRows,
  installHarnessTableDom,
  mountHarnessTable,
  restoreHarnessTableDom,
  summary,
  version,
} from '@/test-support/harness-table.test-util';

let container: HTMLElement;

beforeAll(() => {
  installHarnessTableDom();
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
  restoreHarnessTableDom();
});

describe('harness rows for self and own update paths', () => {
  test('a self-updating CLI reports a known latest and offers the vendor update', () => {
    const el = mountHarnessTable(
      container,
      [summary({ id: 'opencode', label: 'opencode' })],
      [version({
        id: 'opencode',
        label: 'opencode',
        kind: 'self',
        agent: { version: '2.2.5', latest: '2.6.0', updateAvailable: true },
        command: 'opencode upgrade',
      })],
    );
    const text = (harnessRows(el)[0].textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('2.2.5');
    expect(text).toContain('2.6.0');
    expect(Array.from(el.querySelectorAll('button')).some(
      (b) => b.getAttribute('aria-label')?.startsWith('Update opencode'),
    )).toBe(true);
  });

  test('a vendor-managed harness reports a newer version but offers no action', () => {
    const el = mountHarnessTable(
      container,
      [summary({ id: 'antigravity', label: 'antigravity' })],
      [version({
        id: 'antigravity',
        label: 'antigravity',
        kind: 'own',
        agent: { version: '1.5.25', latest: '1.5.32', updateAvailable: true },
      })],
    );
    expect(harnessRows(el)[0].textContent).toContain('1.5.32');
    expect(Array.from(el.querySelectorAll('button')).some(
      (b) => /Update/.test(b.getAttribute('aria-label') ?? ''),
    )).toBe(false);
  });
});
