/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer wiring for an access ladder.
 *
 * The classifier is pinned separately; this file pins the two consequences the
 * composer depends on: the ladder is NOT also a Session Mode chip (and Plan is
 * not a third control for its `plan` value), and Kabmo's own tier stays out of
 * the way — `yolo` beside the agent's "Manual" would auto-answer the requests
 * the mode names.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { useChatTimelineModes } from '@/client/hooks/chat/timeline/modes';
import { useChatTimelineAccessMode } from '@/client/hooks/chat/timeline/access-mode';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { SessionModeState } from '@kabmo-labs/kabmo-harness/session-modes';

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

const CAPABILITIES = {
  harness: 'claude',
  modeValues: CLAUDE_LADDER.values.map((choice) => choice.value),
  modeChoices: CLAUDE_LADDER.values,
  modeCurrent: 'default',
};

let container: HTMLElement;

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  container = document.body.appendChild(document.createElement('div'));
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
});

afterAll(() => restoreDomGlobals());

function ModesProbe() {
  const modes = useChatTimelineModes('new-1790756769132', CAPABILITIES);
  return h(
    'div',
    null,
    h('span', { id: 'session' }, modes.sessionMode?.currentValue ?? 'none'),
    h('span', { id: 'ladder' }, modes.accessLadder?.currentValue ?? 'none'),
    h('span', { id: 'plan' }, String(modes.planAvailable)),
    h('span', { id: 'spawn' }, modes.pendingAgentModeRef.current ?? 'none'),
    h('button', { id: 'bypass', onClick: () => modes.onSelectSessionMode?.('bypassPermissions') }, 'bypass'),
  );
}

function AccessProbe({ harness, ladderOwnsAccess }: { harness: string; ladderOwnsAccess: boolean }) {
  const { accessMode } = useChatTimelineAccessMode({ omp_access_mode: 'yolo' }, harness, ladderOwnsAccess);
  return h('span', { id: 'access' }, accessMode);
}

describe('an access ladder in the composer', () => {
  test('is the Access Control, not a second Session Mode chip', async () => {
    await act(async () => { render(h(ModesProbe, {}), container); });
    expect(container.querySelector('#ladder')?.textContent).toBe('default');
    expect(container.querySelector('#session')?.textContent).toBe('none');
    // Plan is one of the ladder's rows, so a separate Plan button would be a
    // second control for the same value.
    expect(container.querySelector('#plan')?.textContent).toBe('false');
  });

  test('the pending pick is what the spawn must request', async () => {
    await act(async () => { render(h(ModesProbe, {}), container); });
    await act(async () => { (container.querySelector('#bypass') as HTMLButtonElement).click(); });
    await act(async () => {});
    expect(container.querySelector('#ladder')?.textContent).toBe('bypassPermissions');
    expect(container.querySelector('#spawn')?.textContent).toBe('bypassPermissions');
  });

  test('Kabmo’s stored tier cannot auto-answer beside the agent’s mode', async () => {
    await act(async () => { render(h(AccessProbe, { harness: 'claude', ladderOwnsAccess: true }), container); });
    expect(container.querySelector('#access')?.textContent).toBe('always-ask');
  });

  test('a harness that never asks keeps the tier inert too', async () => {
    // The chip is not drawn, but the SEND path still carries `accessMode`; a
    // stored `yolo` there would silently auto-answer anything the agent later
    // routed through Kabmo, over a dialog nobody was shown.
    await act(async () => { render(h(AccessProbe, { harness: 'jcode', ladderOwnsAccess: false }), container); });
    expect(container.querySelector('#access')?.textContent).toBe('always-ask');
  });

  test('an agent that asks keeps the operator’s pick', async () => {
    await act(async () => { render(h(AccessProbe, { harness: 'omp-rpc', ladderOwnsAccess: false }), container); });
    expect(container.querySelector('#access')?.textContent).toBe('yolo');
  });
});
