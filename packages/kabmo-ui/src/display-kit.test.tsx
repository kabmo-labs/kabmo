/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The display kit: cards, badges, avatars and loading marks. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import {
  Avatar,
  AvatarGroup,
  Badge,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  Chip,
  Skeleton,
  Spinner,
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

describe('card', () => {
  test('a draggable Card keeps its label, layout and drag flag', () => {
    render(
      h(Card, {
        draggable: true,
        onDragStart: () => {},
        onDragEnd: () => {},
        ariaLabel: 'P0 card',
        className: 'opacity-40',
        children: 'Body',
      }),
      container,
    );
    const card = container.querySelector('[aria-label="P0 card"]') as HTMLElement;
    expect(card.getAttribute('draggable')).toBe('true');
    expect(card.className).toContain('opacity-40');
    expect(card.textContent).toBe('Body');
  });

  test('Card composes header, body and footer, and acts when clicked', async () => {
    let opened = 0;
    render(
      h(Card, {
        onClick: () => { opened += 1; },
        children: [
          h(CardHeader, { key: 'h', title: 'Card title', description: 'Subtitle', actions: h('button', {}, '⋮') }),
          h(CardBody, { key: 'b', children: 'Card body' }),
          h(CardFooter, { key: 'f', children: h('button', {}, 'Open') }),
        ],
      }),
      container,
    );
    expect(container.textContent).toContain('Card title');
    expect(container.textContent).toContain('Card body');
    const card = container.querySelector('[role="button"]') as HTMLElement;
    await act(async () => card.click());
    expect(opened).toBe(1);
  });

  test('a control in the card keeps its own click', async () => {
    let opened = 0;
    let refreshed = 0;
    render(
      h(Card, {
        onClick: () => { opened += 1; },
        children: h('button', { id: 'refresh', onClick: () => { refreshed += 1; } }, 'Refresh'),
      }),
      container,
    );
    await act(async () => (container.querySelector('#refresh') as HTMLButtonElement).click());
    expect(refreshed).toBe(1);
    expect(opened).toBe(0);
  });
});

describe('marks', () => {
  test('Badge carries its tone and Chip can be removed', async () => {
    let removed = 0;
    render(
      h('div', {}, [
        h(Badge, { key: 'b', tone: 'success', children: 'Open' }),
        h(Chip, { key: 'c', tone: 'warning', onRemove: () => { removed += 1; }, children: 'bug' }),
      ]),
      container,
    );
    expect(container.querySelector('span')?.className).toContain('text-success-text');
    const remove = container.querySelector('button[aria-label="Remove bug"]') as HTMLButtonElement;
    await act(async () => remove.click());
    expect(removed).toBe(1);
  });

  test('Avatar falls back to initials and AvatarGroup adds a tail', () => {
    render(
      h('div', {}, [
        h(Avatar, { key: 'a', name: 'Ada Lovelace' }),
        h(AvatarGroup, {
          key: 'g',
          max: 2,
          people: [{ name: 'A One' }, { name: 'B Two' }, { name: 'C Three' }],
        }),
      ]),
      container,
    );
    expect(container.textContent).toContain('AL');
    expect(container.textContent).toContain('+1');
    expect(container.querySelector('[role="img"][aria-label="Ada Lovelace"]')).not.toBeNull();
  });

  test('Skeleton and Spinner are the two loading marks', () => {
    render(
      h('div', {}, [
        h(Skeleton, { key: 's', widthClass: 'w-10', heightClass: 'h-2' }),
        h(Spinner, { key: 'p', label: 'Loading runs' }),
      ]),
      container,
    );
    expect(container.querySelector('[aria-hidden="true"]')?.className).toContain('animate-pulse');
    expect(container.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe('Loading runs');
  });
});
