/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The navigation kit: selection, hierarchy and paging. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import {
  AnchorNav,
  Breadcrumb,
  MenuBar,
  NavList,
  Pagination,
  SidebarNav,
  TabList,
  TabPanel,
  Tabs,
  TreeView,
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
  restoreDom();
});

describe('tabs', () => {
  test('TabList selects and TabPanel shows only that tab', async () => {
    const seen: string[] = [];
    render(
      h(Tabs, {
        value: 'a',
        ariaLabel: 'Sections',
        onChange: (next) => seen.push(next),
        children: [
          h(TabList, {
            key: 'list',
            items: [
              { value: 'a', label: 'One' },
              { value: 'b', label: 'Two' },
            ],
          }),
          h(TabPanel, { key: 'a', value: 'a', children: 'Panel A' }),
          h(TabPanel, { key: 'b', value: 'b', children: 'Panel B' }),
        ],
      }),
      container,
    );
    expect(container.querySelector('[role="tablist"]')).not.toBeNull();
    expect(container.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Sections');
    expect(container.textContent).toContain('Panel A');
    expect(container.textContent).not.toContain('Panel B');
    const tabs = [...container.querySelectorAll('[role="tab"]')] as HTMLButtonElement[];
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    const panel = container.querySelector('[role="tabpanel"]') as HTMLElement;
    expect(tabs[0].getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs[0].id);
    await act(async () => tabs[1].click());
    expect(seen).toEqual(['b']);
  });
});

describe('lists', () => {
  test('NavList and SidebarNav mark the current destination', async () => {
    const seen: string[] = [];
    render(
      h(SidebarNav, {
        title: 'Sections',
        ariaLabel: 'Sections',
        value: 'issues',
        onChange: (next) => seen.push(next),
        items: [
          { value: 'issues', label: 'Issues', hint: '2' },
          { value: 'pulls', label: 'Pull requests' },
        ],
      }),
      container,
    );
    expect(container.textContent).toContain('Sections');
    const active = container.querySelector('[aria-current="page"]') as HTMLButtonElement;
    expect(active.textContent).toContain('Issues');
    const buttons = [...container.querySelectorAll('button')] as HTMLButtonElement[];
    await act(async () => buttons[1].click());
    expect(seen).toEqual(['pulls']);
  });

  test('a responsive NavList carries an icon, a short label and one accessible name', async () => {
    const seen: string[] = [];
    render(
      h(NavList, {
        ariaLabel: 'Sections',
        orientation: 'responsive',
        className: 'min-h-0',
        value: 'issues',
        onChange: (next) => seen.push(next),
        items: [
          {
            value: 'issues',
            label: 'Issues',
            shortLabel: 'Iss',
            ariaLabel: 'Issues, 2 items',
            title: 'Issues',
            hint: '2',
            icon: h('span', { 'data-icon': 'issues' }, '#'),
          },
          { value: 'pulls', label: 'Pull requests' },
        ],
      }),
      container,
    );
    const first = container.querySelector('button[aria-label="Issues, 2 items"]') as HTMLButtonElement;
    expect(first.getAttribute('title')).toBe('Issues');
    expect(first.querySelector('[data-icon="issues"]')).not.toBeNull();
    expect(first.textContent).toContain('Issues');
    expect(first.textContent).toContain('Iss');
    expect((container.querySelector('nav') as HTMLElement).className).toContain('overflow-x-auto');
    await act(async () => first.click());
    expect(seen).toEqual(['issues']);
  });

  test('a short-label row without an explicit ariaLabel keeps the long label as its name', () => {
    render(
      h(NavList, {
        ariaLabel: 'Sections',
        orientation: 'responsive',
        value: 'issues',
        onChange: () => {},
        items: [{ value: 'issues', label: 'Issues', shortLabel: 'Iss' }],
      }),
      container,
    );
    const row = container.querySelector('nav button') as HTMLButtonElement;
    expect(row.getAttribute('aria-label')).toBe('Issues');
  });

  test('TreeView and MenuBar move focus with the arrow keys', async () => {
    render(
      h('div', {}, [
        h(TreeView, {
          key: 'tree',
          ariaLabel: 'Files',
          nodes: [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }],
          expanded: [],
          onToggle: () => {},
          selected: 'a',
        }),
        h(MenuBar, {
          key: 'bar',
          items: [
            { id: 'one', label: 'One', onSelect: () => {} },
            { id: 'two', label: 'Two', onSelect: () => {} },
          ],
        }),
      ]),
      container,
    );
    const treeRows = [...container.querySelectorAll<HTMLButtonElement>('[data-tree-item]')];
    treeRows[0].focus();
    await act(async () => {
      treeRows[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    expect(document.activeElement).toBe(treeRows[1]);

    const menuRows = [...container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    menuRows[0].focus();
    await act(async () => {
      menuRows[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(document.activeElement).toBe(menuRows[1]);
  });

  test('Breadcrumb links all but the current page', async () => {
    let opened = 0;
    render(
      h(Breadcrumb, {
        items: [{ label: 'Repo', onClick: () => { opened += 1; } }, { label: 'File' }],
      }),
      container,
    );
    const link = container.querySelector('button') as HTMLButtonElement;
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe('File');
    await act(async () => link.click());
    expect(opened).toBe(1);
  });
});

describe('paging and hierarchy', () => {
  test('Pagination moves by one and by page', async () => {
    const seen: number[] = [];
    render(h(Pagination, { page: 5, totalPages: 10, onChange: (next) => seen.push(next) }), container);
    const buttons = [...container.querySelectorAll('button')] as HTMLButtonElement[];
    await act(async () => (buttons.find((button) => button.getAttribute('aria-label') === 'Previous page') as HTMLButtonElement).click());
    await act(async () => (buttons.find((button) => button.textContent === '10') as HTMLButtonElement).click());
    expect(seen).toEqual([4, 10]);
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe('5');
  });

  test('TreeView expands a node and selects a child', async () => {
    const toggled: string[] = [];
    const selected: string[] = [];
    render(
      h(TreeView, {
        ariaLabel: 'Files',
        nodes: [
          {
            id: 'src',
            label: 'src',
            children: [{ id: 'app', label: 'app.tsx' }],
          },
        ],
        expanded: [],
        onToggle: (id) => toggled.push(id),
        onSelect: (id) => selected.push(id),
      }),
      container,
    );
    expect(container.textContent).not.toContain('app.tsx');
    const expand = container.querySelector('button[aria-label="Expand src"]') as HTMLButtonElement;
    await act(async () => expand.click());
    expect(toggled).toEqual(['src']);

    const open = document.createElement('div');
    render(
      h(TreeView, {
        ariaLabel: 'Files',
        nodes: [{ id: 'src', label: 'src', children: [{ id: 'app', label: 'app.tsx' }] }],
        expanded: ['src'],
        onToggle: () => {},
        onSelect: (id) => selected.push(id),
      }),
      open,
    );
    const child = [...open.querySelectorAll('button')].find((button) => button.textContent === 'app.tsx') as HTMLButtonElement;
    await act(async () => child.click());
    expect(selected).toEqual(['app']);
    open.remove();
  });

  test('MenuBar and AnchorNav report their actions', async () => {
    let menu = 0;
    render(
      h('div', {}, [
        h(MenuBar, { key: 'm', items: [{ id: 'file', label: 'File', onSelect: () => { menu += 1; } }] }),
        h(AnchorNav, {
          key: 'a',
          ariaLabel: 'On this page',
          activeId: 'intro',
          items: [{ id: 'intro', label: 'Intro' }, { id: 'usage', label: 'Usage' }],
        }),
      ]),
      container,
    );
    const item = container.querySelector('[role="menuitem"]') as HTMLButtonElement;
    await act(async () => item.click());
    expect(menu).toBe(1);
    expect(container.querySelector('a[href="#intro"]')?.getAttribute('aria-current')).toBe('location');
  });
});
