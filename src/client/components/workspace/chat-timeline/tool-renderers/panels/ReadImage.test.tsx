/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A `read` picture carries omp 19.9.2's full-quality `original` blob, with the
 * model copy as the fallback when that blob cannot be loaded.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ReadImage } from '@/client/components/workspace/chat-timeline/tool-renderers/panels/ReadImage';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
});

afterAll(() => restoreDomGlobals());

describe('ReadImage', () => {
  test('falls back to the model copy when the original image fails to load', () => {
    act(() => {
      render(h(ReadImage, {
        src: '/api/omp/blob?hash=original',
        fallbackSrc: 'data:image/png;base64,AAAA',
        name: 'screen.png',
      }), container);
    });
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('/api/omp/blob?hash=original');

    act(() => { img.dispatchEvent(new window.Event('error')); });
    expect(container.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
  });
});
