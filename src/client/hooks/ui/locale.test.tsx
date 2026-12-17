/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { applyDocumentLocale, useT } from '@/client/hooks/ui/locale';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement | null = null;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = null;
});

afterAll(() => {
  restoreDomGlobals();
});

function Probe() {
  const t = useT();
  return <span>{t('settings.searchPlaceholder')}</span>;
}

describe('document locale', () => {
  test('applies lang and updates subscribed translations from the event detail', () => {
    container = document.body.appendChild(document.createElement('div'));
    act(() => render(h(Probe, {}), container as HTMLElement));
    expect(container.textContent).toContain('Search settings');

    act(() => {
      applyDocumentLocale('id');
    });
    expect(document.documentElement.lang).toBe('id');
    expect(container.textContent).toContain('Cari pengaturan');

    act(() => {
      applyDocumentLocale('en');
    });
    expect(container.textContent).toContain('Search settings');
  });
});
