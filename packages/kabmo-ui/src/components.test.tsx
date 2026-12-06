/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The layout kit's title row.
 *
 * The drift this pins: every plugin used to draw its own header, and the
 * metrics disagreed (`h-9`/`h-10`/`h-11`, `px-2`/`px-2.5`/`px-3`, uppercase or
 * not, with or without a name). `PanelHeader` is the one implementation; a
 * caller that drops it brings the drift back.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { createRef } from 'preact';
import { Button, ColumnHeader, IconButton, ListRow, Panel, PanelHeader, PanelToolbar, Section, Segmented, Sheet } from '@kabmo-labs/kabmo-ui/components';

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

describe('PanelHeader', () => {
  test('draws the name, meta, actions and toolbar in one fixed frame', () => {
    render(
      h(
        PanelHeader,
        {
          title: 'Forge',
          icon: h('span', { id: 'mark' }),
          meta: h('span', { id: 'count' }, '3'),
          actions: h('button', { id: 'refresh' }, 'R'),
          children: h('div', { id: 'toolbar' }),
        },
      ),
      container,
    );

    const header = container.querySelector('header');
    expect(header).not.toBeNull();
    expect(header?.className).toContain('border-b');
    // One height for every panel.
    expect(header?.querySelector('.h-10')).not.toBeNull();
    const title = [...(header?.querySelectorAll('span') ?? [])].find((node) => node.textContent === 'Forge');
    expect(title?.className).toContain('uppercase');
    expect(title?.className).toContain('tracking-wider');
    expect(container.querySelector('#mark')).not.toBeNull();
    expect(container.querySelector('#count')).not.toBeNull();
    expect(container.querySelector('#refresh')).not.toBeNull();
    expect(container.querySelector('#toolbar')).not.toBeNull();
  });

  test('show=false hides the NAME row but keeps the controls', () => {
    render(
      h(
        PanelHeader,
        { title: 'Actions', show: false, children: h('div', { id: 'toolbar' }) },
      ),
      container,
    );

    const header = container.querySelector('header');
    expect(header?.textContent).not.toContain('Actions');
    expect(container.querySelector('#toolbar')).not.toBeNull();
  });

  test('Panel uses the same header, so its title cannot drift', () => {
    render(h(Panel, { title: 'Stats', children: h('p', { id: 'body' }, 'body') }), container);

    expect(container.querySelector('header')?.textContent).toContain('Stats');
    expect(container.querySelector('#body')).not.toBeNull();
  });
});

describe('PanelToolbar', () => {
  test('is the 40px chrome row, and wrap grows it instead of clipping', () => {
    render(
      h(PanelToolbar, { wrap: true, children: h('button', {}, 'scope') }),
      container,
    );
    const row = container.firstElementChild as HTMLElement;
    // The title bar's own height: a plugin's picker must sit on the same line.
    expect(row.className).toContain('min-h-10');
    expect(row.className).toContain('px-3');
    expect(row.className).toContain('select-none');
    expect(row.className).toContain('flex-wrap');
  });
});

describe('Sheet', () => {
  test('draws the same title row as a panel, with one close control', () => {
    let closed = 0;
    render(
      h(Sheet, {
        title: 'Stages',
        meta: h('span', { id: 'meta' }, '4'),
        onClose: () => { closed += 1; },
        footer: h('button', { id: 'save' }, 'Save'),
        children: h('p', { id: 'sheet-body' }, 'body'),
      }),
      container,
    );

    const sheet = container.querySelector('aside');
    expect(sheet).not.toBeNull();
    const title = [...(sheet?.querySelectorAll('span') ?? [])].find((node) => node.textContent === 'Stages');
    expect(title?.className).toContain('uppercase');
    expect(container.querySelector('#meta')).not.toBeNull();
    expect(container.querySelector('#sheet-body')).not.toBeNull();
    expect(container.querySelector('#save')).not.toBeNull();
    const close = container.querySelector('button[aria-label="Close"]') as HTMLButtonElement;
    close.click();
    expect(closed).toBe(1);
  });
});

describe('Segmented', () => {
  test('is one group, and reports the chosen value', () => {
    const seen: string[] = [];
    render(
      h(Segmented, {
        value: 'all',
        options: [
          { value: 'all', label: 'All' },
          { value: 'open', label: 'Open' },
        ],
        ariaLabel: 'State filter',
        onChange: (value) => seen.push(value),
      }),
      container,
    );

    const group = container.querySelector('[role="group"]');
    expect(group?.getAttribute('aria-label')).toBe('State filter');
    const buttons = [...(group?.querySelectorAll('button') ?? [])];
    expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    buttons[1].click();
    expect(seen).toEqual(['open']);
  });
});

describe('Button', () => {
  test('one padding and tone per role, and it forwards a ref', () => {
    const ref = createRef<HTMLButtonElement>();
    render(
      h(
        'div',
        {},
        [
          h(Button, { onClick: () => {}, children: 'Default' }),
          h(Button, { variant: 'primary', size: 'sm', type: 'submit', ref, children: 'Save' }),
          h(Button, { variant: 'danger', size: 'xs', children: 'Delete' }),
        ],
      ),
      container,
    );

    const [cancel, save, remove] = [...container.querySelectorAll('button')];
    expect(save.type).toBe('submit');
    expect(save.className).toContain('bg-ink');
    expect(save.className).toContain('text-[11px]');
    expect(remove.className).toContain('text-error');
    expect(remove.className).toContain('text-[10px]');
    expect(ref.current).toBe(save);
    expect(cancel.className).toContain('text-xs');
  });
});

describe('Section', () => {
  test('is a fieldset with the kit legend', () => {
    render(h(Section, { legend: 'Agent', children: h('p', { id: 'section-body' }, 'body') }), container);
    expect(container.querySelector('fieldset')).not.toBeNull();
    expect(container.querySelector('legend')?.className).toContain('uppercase');
    expect(container.querySelector('legend')?.textContent).toBe('Agent');
    expect(container.querySelector('#section-body')).not.toBeNull();
  });
});

describe('ColumnHeader', () => {
  test('carries title, count, meta and one trailing action', () => {
    render(
      h(ColumnHeader, {
        title: 'Todo',
        count: 3,
        meta: h('span', { id: 'column-meta' }, 'session'),
        actions: h('button', { id: 'add-card' }, '+'),
      }),
      container,
    );
    expect(container.querySelector('header')?.textContent).toContain('Todo');
    // A lane header is a panel row, not a shorter one of its own.
    expect(container.querySelector('header')?.className).toContain('h-10');
    expect(container.querySelector('#column-meta')).not.toBeNull();
    expect(container.querySelector('#add-card')).not.toBeNull();
  });
});

describe('ListRow', () => {
  test('is a button when it acts, and a div when it does not', () => {
    let opened = 0;
    render(
      h(
        'div',
        {},
        [
          h(ListRow, {
            key: 'a',
            onClick: () => { opened += 1; },
            selected: true,
            data: { 'data-row': '1' },
            children: h('span', {}, 'row'),
          }),
          h(ListRow, { key: 'b', children: h('span', {}, 'static') }),
        ],
      ),
      container,
    );

    const button = container.querySelector('button[data-row="1"]') as HTMLButtonElement;
    expect(button).not.toBeNull();
    expect(button.getAttribute('aria-current')).toBe('true');
    expect(button.className).toContain('border-b');
    button.click();
    expect(opened).toBe(1);
    expect(container.querySelectorAll('button')).toHaveLength(1);
    expect(container.textContent).toContain('static');
  });
});

describe('IconButton', () => {
  test('requires a name for the glyph and applies the icon frame', () => {
    let clicked = 0;
    render(
      h(IconButton, { ariaLabel: 'Refresh', onClick: () => { clicked += 1; }, children: h('span', {}, '↻') }),
      container,
    );

    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Refresh');
    expect(button.getAttribute('title')).toBe('Refresh');
    expect(button.className).toContain('hover:bg-ink/5');
    button.click();
    expect(clicked).toBe(1);
  });
});
