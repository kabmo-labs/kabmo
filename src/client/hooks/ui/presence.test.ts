/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { Window } from 'happy-dom';

import { usePresence } from '@/client/hooks/ui/presence';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const EXIT_MS = 12;

let container: HTMLElement;
let win: Window;
let open = true;

function Probe() {
  const presence = usePresence(open, EXIT_MS);
  if (!presence.mounted) return null;
  return h('div', {
    'data-testid': 'surface',
    'data-leaving': String(presence.leaving),
  });
}

const surface = () => container.querySelector('[data-testid="surface"]');

function advance(ms: number) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  win = new Window({ url: 'http://localhost' });
  installDomGlobals(win);
  container = document.createElement('div');
  document.body.appendChild(container);
  open = true;
});

afterEach(() => {
  act(() => render(null, container));
  container.remove();
  restoreDomGlobals();
  jest.useRealTimers();
});

describe('usePresence', () => {
  test('an open surface is mounted and not leaving', () => {
    act(() => render(h(Probe, {}), container));
    expect(surface()).not.toBeNull();
    expect(surface()?.getAttribute('data-leaving')).toBe('false');
  });

  test('closing keeps the node mounted with the leaving flag until the exit lands', () => {
    act(() => render(h(Probe, {}), container));

    open = false;
    act(() => render(h(Probe, {}), container));
    // The exit has DOM to animate: this is the whole reason the hook exists.
    expect(surface()).not.toBeNull();
    expect(surface()?.getAttribute('data-leaving')).toBe('true');

    advance(EXIT_MS + 1);
    expect(surface()).toBeNull();
  });

  test('reopening during the exit cancels the unmount', () => {
    act(() => render(h(Probe, {}), container));

    open = false;
    act(() => render(h(Probe, {}), container));

    open = true;
    act(() => render(h(Probe, {}), container));
    expect(surface()).not.toBeNull();
    expect(surface()?.getAttribute('data-leaving')).toBe('false');

    advance(EXIT_MS + 1);
    expect(surface()).not.toBeNull();
  });

  test('reduced motion unmounts without keeping a focusable surface alive', () => {
    // The hook reads the query at mount; a stub that always matches is the
    // reader who turned motion off before opening the app.
    win.matchMedia = ((query: string) =>
      ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList) as unknown as typeof win.matchMedia;

    act(() => render(h(Probe, {}), container));
    open = false;
    act(() => render(h(Probe, {}), container));
    expect(surface()).toBeNull();
  });
});
