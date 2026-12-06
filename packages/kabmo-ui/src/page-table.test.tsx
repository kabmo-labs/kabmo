/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The page chrome and table kit. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import {
  BackButton,
  DataTable,
  LinkButton,
  PageFooter,
  PageHeader,
  Table,
  TableCell,
  TableRow,
  ToolbarGroup,
} from '@kabmo-labs/kabmo-ui/components';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event'] as const;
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

describe('page chrome', () => {
  test('LinkButton and BackButton report their clicks', async () => {
    let links = 0;
    let backs = 0;
    render(
      h('div', {}, [
        h(LinkButton, { key: 'l', onClick: () => { links += 1; }, children: 'Open' }),
        h(BackButton, { key: 'b', onClick: () => { backs += 1; } }),
      ]),
      container,
    );
    const buttons = [...container.querySelectorAll('button')] as HTMLButtonElement[];
    await act(async () => buttons[0].click());
    await act(async () => buttons[1].click());
    expect(links).toBe(1);
    expect(backs).toBe(1);
    expect(buttons[1].textContent).toContain('Back');
  });

  test('PageHeader, PageFooter and ToolbarGroup compose a page', () => {
    render(
      h('div', {}, [
        h(PageHeader, {
          key: 'h',
          title: 'Commands',
          description: 'A repository listing',
          actions: h('button', {}, 'Refresh'),
          breadcrumb: h('span', {}, 'repo'),
        }),
        h(ToolbarGroup, { key: 't', align: 'end', children: h('button', {}, 'Run') }),
        h(PageFooter, { key: 'f', children: '3 commands' }),
      ]),
      container,
    );
    expect(container.querySelector('h2')?.textContent).toBe('Commands');
    expect(container.textContent).toContain('A repository listing');
    expect(container.textContent).toContain('Refresh');
    expect(container.textContent).toContain('Run');
    expect(container.querySelector('footer')?.textContent).toContain('3 commands');
  });
});

describe('table', () => {
  test('Table, TableRow and TableCell keep the header semantics', () => {
    render(
      h(Table, {
        ariaLabel: 'Runs',
        children: [
          h('thead', { key: 'head', children: h('tr', {}, h(TableCell, { header: true, children: 'Name' })) }),
          h('tbody', { key: 'body', children: h(TableRow, { children: h(TableCell, { children: 'build' }) }) }),
        ],
      }),
      container,
    );
    expect(container.querySelector('table')?.getAttribute('aria-label')).toBe('Runs');
    expect((container.querySelector('table')?.parentElement as HTMLElement).tabIndex).toBe(0);
    expect(container.querySelector('th')?.textContent).toBe('Name');
    expect(container.querySelector('td')?.textContent).toBe('build');
  });

  test('DataTable renders rows, selects one and reports a click', async () => {
    const opened: string[] = [];
    render(
      h(DataTable, {
        ariaLabel: 'Issues',
        columns: [
          { id: 'title', label: 'Title' },
          { id: 'state', label: 'State', align: 'right' },
        ],
        rows: [
          { title: 'First', state: 'open' },
          { title: 'Second', state: 'closed' },
        ],
        rowKey: (row) => String(row.title),
        selectedKey: 'First',
        onRowClick: (row) => opened.push(String(row.title)),
      }),
      container,
    );
    const rows = [...container.querySelectorAll('tbody tr')] as HTMLTableRowElement[];
    expect(rows).toHaveLength(2);
    expect(rows[0].getAttribute('aria-selected')).toBe('true');
    await act(async () => rows[1].click());
    expect(opened).toEqual(['Second']);
  });

  test('a control in a row keeps its own click', async () => {
    let rowClicks = 0;
    let controlClicks = 0;
    render(
      h(Table, {
        ariaLabel: 'Runs',
        children: h('tbody', {
          children: h(TableRow, {
            onClick: () => { rowClicks += 1; },
            children: h(TableCell, {
              children: h('button', { id: 'open', onClick: () => { controlClicks += 1; } }, 'Open'),
            }),
          }),
        }),
      }),
      container,
    );
    await act(async () => (container.querySelector('#open') as HTMLButtonElement).click());
    expect(controlClicks).toBe(1);
    expect(rowClicks).toBe(0);
  });

  test('DataTable shows the empty state instead of a blank body', () => {
    render(
      h(DataTable, {
        ariaLabel: 'Issues',
        columns: [{ id: 'title', label: 'Title' }],
        rows: [],
        rowKey: () => 'x',
        emptyText: 'No issues',
      }),
      container,
    );
    expect(container.textContent).toContain('No issues');
  });
});
