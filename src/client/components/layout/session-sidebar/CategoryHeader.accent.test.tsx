/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The classic workspace header's folder action.
 *
 * It opens the SAME workspace the row names, so its glyph must carry the
 * workspace's picked accent (`--project-accent`) rather than the generated hue
 * for `FolderOpen` — the colour mode painted it 330 (pink) regardless of the
 * project, which is the reported "warna folder workspace" defect.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';

import { CategoryHeader } from '@/client/components/layout/session-sidebar/CategoryHeader';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { WorkspaceFolderData } from '@/shared/types';

let host: HTMLElement | null = null;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = null;
});

afterAll(() => {
  restoreDomGlobals();
});

const folder: WorkspaceFolderData = {
  id: 7,
  name: 'kabmo',
  accentColor: '#38bdf8',
  isExpanded: true,
  hasMore: false,
  totalSessions: 0,
  sessions: [],
};

function mount(): HTMLElement {
  host = document.body.appendChild(document.createElement('div'));
  render(
    h(CategoryHeader, {
      folder,
      isOpen: true,
      onToggleFolder: () => {},
      checkbox: null,
      batchActive: false,
      showMenu: false,
      onToggleMenu: () => {},
      onCloseMenu: () => {},
      onNewSession: () => {},
      onOpenWorkspacePanels: () => {},
      confirmDelete: false,
      onPin: () => {},
      onDelete: () => {},
      onRequestDelete: () => {},
      onCancelDelete: () => {},
    }),
    host,
  );
  return host;
}

describe('classic workspace header folder action', () => {
  test('it carries the workspace accent', () => {
    const workspace = mount().querySelector('button[aria-label="Open workspace panels for kabmo"]') as HTMLElement;
    const svg = workspace.querySelector('svg') as SVGElement;
    expect(svg.getAttribute('class')).toContain('project-accent-mark');
    expect(svg.getAttribute('style')).toContain('--project-accent');
  });
});
