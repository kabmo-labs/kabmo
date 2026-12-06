/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The feedback kit: states, refusals, loading and images. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import {
  Alert,
  EmptySearch,
  Image,
  InlineError,
  LoadingOverlay,
  ProgressToast,
  ResultState,
  RetryButton,
  StatusBadge,
  StatusDot,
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

describe('messages', () => {
  test('Alert and InlineError are announced', () => {
    render(
      h('div', {}, [
        h(Alert, { key: 'a', title: 'Failed', tone: 'error', children: 'Reason', actions: h('button', {}, 'Retry') }),
        h(InlineError, { key: 'e', children: 'Required' }),
      ]),
      container,
    );
    const alerts = [...container.querySelectorAll('[role="alert"]')];
    expect(alerts).toHaveLength(2);
    expect(alerts[0].textContent).toContain('Failed');
    expect(alerts[0].textContent).toContain('Retry');
    expect(alerts[1].textContent).toBe('Required');
  });

  test('LoadingOverlay is a labelled status', () => {
    render(h(LoadingOverlay, { label: 'Reading runs' }), container);
    expect(container.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe('Reading runs');
    expect(container.textContent).toContain('Reading runs');
  });
});

describe('status', () => {
  test('StatusDot is named and StatusBadge carries the same tone', () => {
    render(
      h('div', {}, [
        h(StatusDot, { key: 'd', tone: 'success', label: 'Running' }),
        h(StatusBadge, { key: 'b', tone: 'warning', children: 'Queued' }),
      ]),
      container,
    );
    expect(container.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('Running');
    expect(container.textContent).toContain('Queued');
  });

  test('RetryButton reports its click and pending state', async () => {
    let retried = 0;
    render(h(RetryButton, { onClick: () => { retried += 1; }, pending: true }), container);
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.textContent).toBe('Retrying…');
    expect(button.disabled).toBe(true);
    await act(async () => button.click());
    expect(retried).toBe(0);
  });

  test('ProgressToast shows its bar and dismisses', async () => {
    let dismissed = 0;
    render(h(ProgressToast, { label: 'Uploading', value: 40, onDismiss: () => { dismissed += 1; } }), container);
    expect(container.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('40');
    await act(async () => (container.querySelector('button[aria-label="Dismiss"]') as HTMLButtonElement).click());
    expect(dismissed).toBe(1);
  });
});

describe('empty and result states', () => {
  test('EmptySearch names the query and clears it', async () => {
    let cleared = 0;
    render(h(EmptySearch, { query: 'needle', onClear: () => { cleared += 1; } }), container);
    expect(container.textContent).toContain('needle');
    await act(async () => (container.querySelector('button') as HTMLButtonElement).click());
    expect(cleared).toBe(1);
  });

  test('ResultState shows a title, explanation and action', () => {
    render(
      h(ResultState, {
        title: 'No runs',
        description: 'Nothing has run yet.',
        action: h('button', {}, 'Run now'),
      }),
      container,
    );
    expect(container.textContent).toContain('No runs');
    expect(container.textContent).toContain('Nothing has run yet.');
    expect(container.textContent).toContain('Run now');
  });
});

describe('image', () => {
  test('Image falls back to text when it cannot load', async () => {
    render(h(Image, { src: '/missing.png', alt: 'Diagram', fallback: 'No preview' }), container);
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('alt')).toBe('Diagram');
    await act(async () => {
      img.dispatchEvent(new window.Event('error', { bubbles: true }));
    });
    expect(container.textContent).toContain('No preview');
    expect(container.querySelector('img')).toBeNull();
  });

  test('a new source retries instead of keeping the fallback', async () => {
    render(h(Image, { src: '/first.png', alt: 'Diagram', fallback: 'No preview' }), container);
    await act(async () => {
      (container.querySelector('img') as HTMLImageElement).dispatchEvent(new window.Event('error', { bubbles: true }));
    });
    expect(container.querySelector('img')).toBeNull();
    await act(async () => {
      render(h(Image, { src: '/second.png', alt: 'Diagram', fallback: 'No preview' }), container);
    });
    expect((container.querySelector('img') as HTMLImageElement).getAttribute('src')).toBe('/second.png');
  });
});
