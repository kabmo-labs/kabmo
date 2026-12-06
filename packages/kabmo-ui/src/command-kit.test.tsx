/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The command, confirm and remaining surface kit. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import {
  BottomSheet,
  Coachmark,
  CommandMenu,
  CommandPalette,
  ConfirmDialog,
  DialogActions,
  Lightbox,
  NotificationCenter,
  Popconfirm,
  ToastAction,
} from '@kabmo-labs/kabmo-ui/components';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event', 'KeyboardEvent', 'MouseEvent'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
let window_: Window | null = null;
let container: HTMLDivElement;

function installDom(): void {
  window_ = new Window();
  const target = globalThis as unknown as Record<string, unknown>;
  const source = window_ as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = source[key];
  }
}

function restoreDom(): void {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    const value = nativeGlobals[key];
    if (value === undefined) delete target[key];
    else target[key] = value;
  }
  window_ = null;
}

beforeEach(() => {
  installDom();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  document.body.replaceChildren();
  restoreDom();
});

const commands = [
  { id: 'alpha', label: 'Alpha', onSelect: () => {} },
  { id: 'beta', label: 'Beta', onSelect: () => {} },
];

describe('command kit', () => {
  test('CommandMenu filters and selects', async () => {
    const picked: string[] = [];
    render(
      h(CommandMenu, {
        commands: commands.map((command) => ({ ...command, onSelect: () => picked.push(command.id) })),
        onSelect: () => picked.push('menu'),
      }),
      container,
    );
    const search = container.querySelector('input') as HTMLInputElement;
    await act(async () => {
      search.value = 'bet';
      search.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    const options = [...container.querySelectorAll('[role="option"]')];
    expect(options).toHaveLength(1);
    await act(async () => (options[0] as HTMLButtonElement).click());
    expect(picked).toEqual(['menu', 'beta']);
  });

  test('CommandPalette portals, runs the command and closes', async () => {
    let picked = '';
    let closed = 0;
    render(
      h(CommandPalette, {
        open: true,
        onClose: () => { closed += 1; },
        commands: [{ id: 'x', label: 'Do it', onSelect: () => { picked = 'x'; } }],
      }),
      container,
    );
    const option = document.querySelector('[role="option"]') as HTMLButtonElement;
    expect(option.textContent).toBe('Do it');
    await act(async () => option.click());
    expect(picked).toBe('x');
    expect(closed).toBe(1);
  });
});

describe('confirmation kit', () => {
  test('ConfirmDialog composes the shared dialog', async () => {
    let confirmed = 0;
    let cancelled = 0;
    render(
      h(ConfirmDialog, {
        open: true,
        title: 'Delete?',
        confirmLabel: 'Delete',
        onConfirm: () => { confirmed += 1; },
        onCancel: () => { cancelled += 1; },
      }),
      container,
    );
    const buttons = [...container.querySelectorAll('button')] as HTMLButtonElement[];
    await act(async () => (buttons.find((button) => button.textContent === 'Delete') as HTMLButtonElement).click());
    await act(async () => (buttons.find((button) => button.textContent === 'Cancel') as HTMLButtonElement).click());
    expect(confirmed).toBe(1);
    expect(cancelled).toBe(1);
  });

  test('Popconfirm confirms from its anchored panel', async () => {
    let confirmed = 0;
    render(h(Popconfirm, { label: 'Remove tag', message: 'Remove it?', onConfirm: () => { confirmed += 1; }, children: '×' }), container);
    const trigger = container.querySelector('button') as HTMLButtonElement;
    await act(async () => trigger.click());
    const confirm = [...container.querySelectorAll('button')].find((button) => button.textContent === 'Confirm') as HTMLButtonElement;
    await act(async () => confirm.click());
    expect(confirmed).toBe(1);
  });

  test('DialogActions is one trailing row', () => {
    render(h(DialogActions, { children: h('button', {}, 'Save') }), container);
    expect(container.textContent).toContain('Save');
    expect(container.querySelector('div')?.className).toContain('justify-end');
  });
});

describe('remaining surfaces', () => {
  test('BottomSheet portals its panel and closes', async () => {
    let closed = 0;
    render(h(BottomSheet, { open: true, title: 'More', onClose: () => { closed += 1; }, children: h('p', {}, 'body') }), container);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('More');
    await act(async () => (document.querySelector('button[aria-label="Close"]') as HTMLButtonElement).click());
    expect(closed).toBe(1);
  });

  test('Lightbox shows the image and closes', async () => {
    let closed = 0;
    render(h(Lightbox, { open: true, src: '/x.png', alt: 'Screenshot', caption: 'Evidence', onClose: () => { closed += 1; } }), container);
    expect(document.querySelector('img')?.getAttribute('alt')).toBe('Screenshot');
    expect(document.body.textContent).toContain('Evidence');
    await act(async () => (document.querySelector('button[aria-label="Close"]') as HTMLButtonElement).click());
    expect(closed).toBe(1);
  });

  test('Coachmark shows its explanation and dismisses', async () => {
    let dismissed = 0;
    render(h(Coachmark, { open: true, title: 'Tip', onDismiss: () => { dismissed += 1; }, children: 'Try this' }), container);
    expect(document.body.textContent).toContain('Tip');
    const button = [...document.querySelectorAll('button')].find((entry) => entry.textContent === 'Got it') as HTMLButtonElement;
    await act(async () => button.click());
    expect(dismissed).toBe(1);
  });

  test('ToastAction runs its action', async () => {
    let ran = 0;
    render(h(ToastAction, { label: 'Undo', onClick: () => { ran += 1; } }), container);
    await act(async () => (container.querySelector('button') as HTMLButtonElement).click());
    expect(ran).toBe(1);
  });

  test('NotificationCenter lists notifications and closes on select', async () => {
    let selected = 0;
    let closed = 0;
    render(
      h(NotificationCenter, {
        open: true,
        onClose: () => { closed += 1; },
        notifications: [{ id: 'n1', title: 'Saved', body: 'All good', at: 'now', onSelect: () => { selected += 1; } }],
      }),
      container,
    );
    const row = [...document.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent?.includes('Saved')) as HTMLButtonElement;
    await act(async () => row.click());
    expect(selected).toBe(1);
    expect(closed).toBe(1);
  });
});
