/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The folder workspace session's opening rule: the right column opens on the
 * folder's last view, or Files the first time. The chat column keeps its normal
 * layout and draws the new-chat composer for the folder.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import { SessionStateContext } from '@/client/hooks/workspace/session-state/context';
import { useWorkspacePanelsMode, type WorkspacePanelsMode } from '@/client/hooks/workspace/workspace-panels-mode';
import { resetSessionStateStore } from '@/shared/lib/workspace/session-state/store';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement | undefined;
let latest: WorkspacePanelsMode | null = null;

function Probe(props: { sessionId: string; reveal: () => void; request: (panel: string) => void }) {
  latest = useWorkspacePanelsMode({
    sessionId: props.sessionId,
    revealPanel: props.reveal,
    requestPanel: props.request,
  });
  return null;
}

async function mount(withWorkspace: boolean, reveal: () => void, request: (panel: string) => void) {
  const sessionId = withWorkspace ? 'workspace-7' : 'real-1';
  container = document.body.appendChild(document.createElement('div'));
  await act(async () => {
    render(
      h(SessionStateContext.Provider, {
        value: { sessionId, ready: true },
        children: h(Probe, { sessionId, reveal, request }),
      }),
      container as HTMLElement,
    );
  });
  await act(async () => {});
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

beforeEach(() => {
  resetSessionStateStore();
  latest = null;
});

afterAll(() => {
  restoreDomGlobals();
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = undefined;
});

describe('useWorkspacePanelsMode', () => {
  test('a workspace session opens Files without touching the chat layout', async () => {
    const requests: string[] = [];
    let reveals = 0;
    await mount(true, () => { reveals += 1; }, (panel) => { requests.push(panel); });

    expect(latest?.active).toBe(true);
    expect(latest?.folderId).toBe('7');
    expect(requests).toEqual(['files']);
    expect(reveals).toBe(1);
  });

  test('a real chat opens nothing', async () => {
    let requests = 0;
    await mount(false, () => {}, () => { requests += 1; });

    expect(latest?.active).toBe(false);
    expect(requests).toBe(0);
  });
});
