/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The branch dropdown differs by mode: History picks a branch and offers no
 * "all" row; Graph defaults to the empty "All branches & tags" choice.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { BranchPicker } from '@/client/components/workspace/git-panel/commit-modal/BranchPicker';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;

function mount(props: Partial<Parameters<typeof BranchPicker>[0]> = {}) {
  const changes: string[] = [];
  render(
    h(BranchPicker, {
      isGraphMode: false,
      value: 'refs/heads/main',
      branches: ['main', 'side'],
      remoteBranches: ['origin/main'],
      workspaceBranch: 'main',
      onChange: (next: string) => changes.push(next),
      ...props,
    }),
    container,
  );
  return changes;
}

function trigger(): HTMLButtonElement {
  const node = container.querySelector('button[role="combobox"]');
  if (!node) throw new Error('no combobox trigger');
  return node as HTMLButtonElement;
}

function options(): HTMLButtonElement[] {
  return [...document.querySelectorAll('[role="option"]')] as HTMLButtonElement[];
}

function click(node: Element) {
  node.dispatchEvent(new (window as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('click', { bubbles: true }));
}

async function open() {
  await act(async () => {
    click(trigger());
    await Promise.resolve();
  });
}

async function choose(label: string) {
  const option = options().find((node) => node.textContent?.includes(label));
  if (!option) throw new Error(`no option ${label}`);
  await act(async () => {
    click(option);
    await Promise.resolve();
  });
}

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
});

describe('commit branch picker', () => {
  test('history selects a branch by full ref and has no all option', async () => {
    const changes = mount();
    expect(trigger().getAttribute('aria-label')).toBe('History branch');
    expect(trigger().textContent).toContain('main');
    await open();
    expect(options().map((node) => node.textContent)).not.toContain(expect.stringContaining('All branches'));
    expect(options().map((node) => node.textContent).join(' ')).toContain('origin/main');
    await choose('side');
    expect(changes).toEqual(['refs/heads/side']);
  });

  test('graph defaults to all and selecting all reports the empty value', async () => {
    const changes = mount({ isGraphMode: true, value: '' });
    expect(trigger().getAttribute('aria-label')).toBe('Graph branch');
    expect(trigger().textContent).toContain('All branches & tags');
    await open();
    expect(options()[0]?.textContent).toContain('All branches & tags');
    await choose('side');
    expect(changes).toEqual(['refs/heads/side']);
    render(null, container);
    container.remove();
    container = document.createElement('div');
    document.body.appendChild(container);
    const graphChanges = mount({ isGraphMode: true, value: 'refs/heads/side' });
    await open();
    await choose('All branches & tags');
    expect(graphChanges).toEqual(['']);
  });

  test('history offers HEAD (detached) when the checkout is detached', async () => {
    mount({ value: 'HEAD', detached: true, workspaceBranch: 'HEAD' });
    expect(trigger().textContent).toContain('HEAD (detached)');
  });
});
