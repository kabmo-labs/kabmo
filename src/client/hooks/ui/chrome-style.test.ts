/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The chrome style reaches the layout through the SAME document attribute CSS
 * reads. This pins both halves of that claim:
 *
 * - `applyChromeStyle` writes/clears `<html data-chrome>` and announces the
 *   change, because a mounted layout has to re-place the controls bar the
 *   moment the style moves;
 * - `useChromeStyle` reads that attribute — not the stored setting — so a
 *   settings write and a document state cannot disagree.
 *
 * The regression this prevents is the floating shell's right-side toggle
 * drawing two controls bars (or none): the fallback title toggle and the
 * detached controls card both key off the style.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import {
  applyChromeStyle,
  CHROME_STYLE_CHANGED_EVENT,
  initChromeStyle,
  readDocumentChromeStyle,
  useChromeStyle,
} from '@/client/hooks/ui/chrome-style';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { primeKabmoSettings } from '@/shared/lib/settings/client';
import type { ChromeStyle } from '@/shared/lib/theme/chrome-style';

let container: HTMLElement;
let observed: ChromeStyle | null = null;

function StyleProbe() {
  observed = useChromeStyle();
  return null;
}

function mountProbe(): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    render(h(StyleProbe, {}), container);
  });
}

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
  }
  document.documentElement.removeAttribute('data-chrome');
  observed = null;
});

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterAll(() => {
  restoreDomGlobals();
});

describe('the chrome style attribute', () => {
  test('floating is written as the attribute CSS keys on', () => {
    const seen: string[] = [];
    const listener = (event: Event) => seen.push((event as CustomEvent<string>).detail);
    window.addEventListener(CHROME_STYLE_CHANGED_EVENT, listener);

    applyChromeStyle('floating');

    expect(document.documentElement.getAttribute('data-chrome')).toBe('floating');
    expect(seen).toEqual(['floating']);
    window.removeEventListener(CHROME_STYLE_CHANGED_EVENT, listener);
  });

  test('classic CLEARS the attribute instead of writing it', () => {
    applyChromeStyle('floating');

    applyChromeStyle('classic');

    expect(document.documentElement.hasAttribute('data-chrome')).toBe(false);
    expect(readDocumentChromeStyle()).toBe('classic');
  });

  test('an unknown value resolves to the floating default and writes the attribute', () => {
    document.documentElement.removeAttribute('data-chrome');

    applyChromeStyle('neon');

    expect(document.documentElement.getAttribute('data-chrome')).toBe('floating');
  });

  test('re-applying the same style announces nothing', () => {
    applyChromeStyle('floating');
    let calls = 0;
    const listener = () => { calls += 1; };
    window.addEventListener(CHROME_STYLE_CHANGED_EVENT, listener);

    applyChromeStyle('floating');

    expect(calls).toBe(0);
    window.removeEventListener(CHROME_STYLE_CHANGED_EVENT, listener);
  });

  test('the boot path applies the stored setting', () => {
    primeKabmoSettings({ chromeStyle: 'floating' });

    initChromeStyle();

    expect(document.documentElement.getAttribute('data-chrome')).toBe('floating');
  });

  test('an install with no stored preference boots floating', () => {
    primeKabmoSettings({});

    initChromeStyle();

    expect(document.documentElement.getAttribute('data-chrome')).toBe('floating');
  });
});

describe('useChromeStyle', () => {
  test('reads the document, initially and after a live change', () => {
    applyChromeStyle('floating');
    mountProbe();
    expect(observed).toBe('floating');

    act(() => applyChromeStyle('classic'));
    expect(observed).toBe('classic');

    act(() => applyChromeStyle('floating'));
    expect(observed).toBe('floating');
  });
});
