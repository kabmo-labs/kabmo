/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The overlay and menu kit: visibility, selection and dismissal. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import {
  ActionMenu,
  AlertDialog,
  Banner,
  Callout,
  ContextMenu,
  Drawer,
  DropdownMenu,
  HoverCard,
  Popconfirm,
  Popover,
  Tooltip,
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

describe('hover overlays', () => {
  test('Tooltip and HoverCard open on focus', async () => {
    render(
      h('div', {}, [
        h(Tooltip, { key: 't', content: 'Tip text', children: h('button', {}, 'trigger') }),
        h(HoverCard, { key: 'h', content: h('p', {}, 'Card text'), children: h('button', {}, 'hover') }),
      ]),
      container,
    );
    const wrappers = [...container.querySelectorAll('span.relative')] as HTMLElement[];
    await act(async () => {
      wrappers[0].dispatchEvent(new window.Event('focusin', { bubbles: true }));
      wrappers[1].dispatchEvent(new window.Event('focusin', { bubbles: true }));
    });
    expect(container.querySelector('[role="tooltip"]')?.textContent).toBe('Tip text');
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain('Card text');
    // The description is on the focusable child, not on a wrapper.
    const trigger = container.querySelector('button') as HTMLButtonElement;
    expect(trigger.getAttribute('aria-describedby')).toBe(container.querySelector('[role="tooltip"]')?.id ?? null);
  });

  test('Popover toggles its panel', async () => {
    render(h(Popover, { trigger: 'Open', ariaLabel: 'Details', children: h('p', {}, 'Panel') }), container);
    const trigger = container.querySelector('button') as HTMLButtonElement;
    await act(async () => trigger.click());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain('Panel');
    await act(async () => trigger.click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  test('Popover closes when the press starts outside it', async () => {
    render(h(Popover, { trigger: 'Open', ariaLabel: 'Details', children: h('p', {}, 'Panel') }), container);
    await act(async () => (container.querySelector('button') as HTMLButtonElement).click());
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => {
      document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  test('Popconfirm closes when the press starts outside it', async () => {
    render(
      h(Popconfirm, {
        label: 'Archive',
        message: 'Archive this?',
        onConfirm: () => {},
        children: h('button', {}, 'Archive'),
      }),
      container,
    );
    await act(async () => (container.querySelector('button') as HTMLButtonElement).click());
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => {
      document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('messages', () => {
  test('Banner and Callout render their tone content', () => {
    render(
      h('div', {}, [
        h(Banner, { key: 'b', tone: 'warning', children: 'Watch out' }),
        h(Callout, { key: 'c', tone: 'error', title: 'Failed', children: 'Reason' }),
      ]),
      container,
    );
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Watch out');
    expect(container.textContent).toContain('Failed');
    expect(container.textContent).toContain('Reason');
  });
});

describe('menus', () => {
  test('DropdownMenu and ActionMenu commit an item and close', async () => {
    let picked = '';
    const menuItems = [{ id: 'a', label: 'Alpha', onSelect: () => { picked = 'a'; } }];
    render(
      h('div', {}, [
        h(DropdownMenu, { key: 'd', label: 'More', items: menuItems }),
        h(ActionMenu, { key: 'a', label: 'Row actions', items: menuItems }),
      ]),
      container,
    );
    const [first, second] = [...container.querySelectorAll('button')] as HTMLButtonElement[];
    await act(async () => first.click());
    expect(container.querySelector('[role="menu"]')).not.toBeNull();
    const item = container.querySelector('[role="menuitem"]') as HTMLButtonElement;
    await act(async () => item.click());
    expect(picked).toBe('a');
    expect(container.querySelector('[role="menu"]')).toBeNull();

    await act(async () => second.click());
    expect(container.querySelector('[role="menu"]')).not.toBeNull();
  });

  test('ContextMenu opens at the pointer and closes on selection', async () => {
    let picked = '';
    render(
      h(ContextMenu, {
        items: [{ id: 'x', label: 'Do it', onSelect: () => { picked = 'x'; } }],
        children: h('p', { id: 'target' }, 'right click me'),
      }),
      container,
    );
    const target = container.querySelector('#target') as HTMLElement;
    await act(async () => {
      target.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 20 }));
    });
    const item = document.querySelector('[role="menuitem"]') as HTMLButtonElement;
    expect(item.textContent).toBe('Do it');
    await act(async () => item.click());
    expect(picked).toBe('x');
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });
});

describe('dialogs', () => {
  test('AlertDialog calls confirm and cancel through the shared shell', async () => {
    let confirmed = 0;
    let cancelled = 0;
    render(
      h(AlertDialog, {
        open: true,
        title: 'Delete card?',
        message: 'This cannot be undone.',
        danger: true,
        confirmLabel: 'Delete',
        onConfirm: () => { confirmed += 1; },
        onCancel: () => { cancelled += 1; },
      }),
      container,
    );
    const buttons = [...container.querySelectorAll('button')] as HTMLButtonElement[];
    const confirm = buttons.find((button) => button.textContent === 'Delete') as HTMLButtonElement;
    const cancel = buttons.find((button) => button.textContent === 'Cancel') as HTMLButtonElement;
    await act(async () => confirm.click());
    await act(async () => cancel.click());
    expect(confirmed).toBe(1);
    expect(cancelled).toBe(1);
  });

  test('Drawer portals its panel and closes', async () => {
    let closed = 0;
    render(
      h(Drawer, {
        open: true,
        title: 'Details',
        onClose: () => { closed += 1; },
        children: h('p', {}, 'Drawer body'),
      }),
      container,
    );
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Details');
    expect(dialog?.textContent).toContain('Drawer body');
    const close = document.querySelector('button[aria-label="Close"]') as HTMLButtonElement;
    await act(async () => close.click());
    expect(closed).toBe(1);
  });

  test('Drawer moves focus inside, locks the page and restores focus on close', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'open';
    document.body.appendChild(trigger);
    trigger.focus();

    await act(async () => {
      render(
        h(Drawer, {
          open: true,
          title: 'Details',
          onClose: () => {},
          children: h('p', {}, 'Body'),
        }),
        container,
      );
    });
    const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    await act(async () => {
      render(null, container);
    });
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
