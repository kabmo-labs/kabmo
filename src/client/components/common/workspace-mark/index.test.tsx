/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The workspace mark: the one thing the composer's folder trigger and the
 * desktop session title bar draw for the same workspace.
 *
 * Two branches, and both are user-visible: a custom image wins over the picked
 * glyph, and a folder with neither still gets the plain default folder rather
 * than an empty slot.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { WorkspaceMark } from '@/client/components/common/workspace-mark';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { WorkspaceFolderData } from '@/shared/types';

const FOLDER: WorkspaceFolderData = {
  id: 1,
  name: 'kabmo',
  isExpanded: true,
  sessions: [],
  hasMore: false,
  totalSessions: 0,
};

let container: HTMLElement;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterAll(() => {
  restoreDomGlobals();
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
});

async function mount(folder: WorkspaceFolderData | null) {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(h(WorkspaceMark, { folder, size: 12 }), container);
  });
  return container;
}

describe('WorkspaceMark', () => {
  test('a custom image wins over the picked glyph', async () => {
    const el = await mount({ ...FOLDER, customIconUrl: 'https://example.test/icon.png' });
    expect(el.querySelector('img')?.getAttribute('src')).toBe('https://example.test/icon.png');
    expect(el.querySelector('svg')).toBeNull();
  });

  test('no folder still draws the default folder glyph', async () => {
    const el = await mount(null);
    expect(el.querySelector('svg')).not.toBeNull();
  });
});
