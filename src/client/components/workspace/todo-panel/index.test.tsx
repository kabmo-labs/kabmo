/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Todo panel's header under the desktop tab strip.
 *
 * Reported defect: on desktop with the tab strip on, the whole Todo header
 * disappeared — the Refresh button with it — while the phone drawer was fine.
 * `title-policy` had classified `todo` as a title-only header, but the strip
 * also carries the refresh control and the live progress text. The strip must
 * suppress only the title; the header row and its controls stay.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { configureUiKit } from '@kabmo-labs/kabmo-ui';
import { makeUiKitServices } from '@kabmo-labs/kabmo-sdk/testing';
import { TodoPanel } from '@/client/components/workspace/todo-panel/index';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { restoreRealtime, silenceRealtime } from '@/test-support/silent-socket';

const SESSION = 's-todo';

let container: HTMLElement;

beforeAll(() => {
  installDomGlobals(new Window({ url: `http://localhost/?sessionId=${SESSION}` }));
  configureUiKit(makeUiKitServices({ context: { sessionId: SESSION, workspacePath: null, theme: 'paper' } }));
});

beforeEach(() => {
  silenceRealtime();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreRealtime();
});

afterAll(() => {
  restoreDomGlobals();
});

async function mount(tabsMode: boolean): Promise<void> {
  await act(async () => {
    render(h(TodoPanel, { tabsMode, active: false }), container);
  });
}

describe('TodoPanel header in the desktop column', () => {
  test('the tab strip keeps the header row and Refresh control, hiding only the repeated title', async () => {
    await mount(true);
    expect(container.querySelector('[data-panel-header]')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Refresh todos"]')).not.toBeNull();
    expect(container.querySelector('h2')).toBeNull();
  });

  test('the rail draws the title as well', async () => {
    await mount(false);
    expect(container.querySelector('[data-panel-header]')).not.toBeNull();
    expect(container.querySelector('h2')?.textContent).toBe('Todos');
    expect(container.querySelector('button[aria-label="Refresh todos"]')).not.toBeNull();
  });
});
