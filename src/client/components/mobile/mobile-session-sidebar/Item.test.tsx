/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone's classic folder row states the same action order as the modern
 * header: disclosure, workspace panels, new chat, options. A folder button on
 * the wrong side of the chevron is the regression this pins.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';

import { MobileSessionCategory } from '@/client/components/mobile/mobile-session-sidebar/Item';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { WorkspaceFolderData } from '@/shared/types';

let container: HTMLElement | undefined;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterAll(() => {
  restoreDomGlobals();
});

function mount(activeSessionId: string | null = null) {
  container = document.body.appendChild(document.createElement('div'));
  const folder = {
    id: 7,
    name: 'kabmo',
    isExpanded: true,
    sessions: [],
    hasMore: false,
    totalSessions: 0,
    accentColor: '#38bdf8',
  } as unknown as WorkspaceFolderData;
  render(
    h(MobileSessionCategory, {
      folder,
      activeSessionId,
      onSelectSession: () => {},
      onNewSessionForFolder: () => {},
      onOpenWorkspacePanels: () => {},
      isExpanded: true,
      onToggleExpand: () => {},
    }),
    container,
  );
  return container;
}

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = undefined;
});

describe('phone classic folder row', () => {
  test('the action cluster is chevron · folder · + · options', () => {
    const host = mount();
    const header = host.querySelector('[data-testid="session-folder"] > div') as HTMLElement;
    const actions = header.lastElementChild as HTMLElement;
    const [count, disclosure, workspace, newChat, options] = Array.from(actions.children) as HTMLElement[];

    expect(count.textContent?.trim()).toBe('0');
    expect(disclosure.querySelector('svg')).not.toBeNull();
    expect(workspace.getAttribute('aria-label')).toBe('Open workspace panels for kabmo');
    const folderGlyph = workspace.querySelector('svg') as SVGElement;
    expect(folderGlyph.getAttribute('class')).toContain('project-accent-mark');
    expect(folderGlyph.getAttribute('style')).toContain('--project-accent');
    expect(newChat.getAttribute('aria-label')).toBe('New session in kabmo');
    expect(options.querySelector('[aria-label="Options for kabmo"]')).not.toBeNull();
  });

  test('the folder button looks pressed while this workspace is open', () => {
    const host = mount('workspace-7');
    const header = host.querySelector('[data-testid="session-folder"] > div') as HTMLElement;
    const actions = header.lastElementChild as HTMLElement;
    const workspace = actions.children[2] as HTMLElement;

    expect(workspace.getAttribute('aria-pressed')).toBe('true');
    expect(workspace.className).toContain('bg-ink/15');
    expect(workspace.className).toContain('shadow-inner');
  });
});
