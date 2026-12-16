/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The audio viewer against happy-dom.
 *
 * The claims that fail visibly in a browser: a native `<audio>` element pointed
 * at the source URL, a decode error REPORTED instead of a silent inert bar, and
 * a source with no bytes reported rather than rendered empty.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { ByteSource } from '@/client/components/workspace/editor/viewers/bytes';
import type { AudioView as AudioViewType } from '@/client/components/workspace/editor/viewers/AudioView';

let AudioView: typeof AudioViewType;
let container: HTMLElement;
let createCount = 0;

beforeAll(async () => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  const urlWithObjectUrls = URL as typeof URL & {
    createObjectURL: (blob: Blob) => string;
    revokeObjectURL: (url: string) => void;
  };
  urlWithObjectUrls.createObjectURL = () => `blob:mock/${createCount++}`;
  urlWithObjectUrls.revokeObjectURL = () => {};
  ({ AudioView } = await import('@/client/components/workspace/editor/viewers/AudioView'));
});

afterAll(() => restoreDomGlobals());

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
});

async function mount(node: unknown) {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(node as never, container);
  });
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  await act(async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  });
  return container;
}

function handleSource(id: string): ByteSource {
  return {
    id,
    url: null,
    mimeType: 'audio/mpeg',
    loadBytes: async () => new Uint8Array([0x49, 0x44, 0x33]).buffer,
  };
}

describe('AudioView', () => {
  test('draws a native audio element with controls and metadata preload', async () => {
    await mount(h(AudioView, { source: handleSource('track-a'), name: 'track.mp3', revision: 0 }));
    const audio = container.querySelector('audio');
    expect(audio).not.toBeNull();
    expect(audio?.hasAttribute('controls')).toBe(true);
    expect(audio?.getAttribute('preload')).toBe('metadata');
    expect(audio?.getAttribute('src')).toBe('blob:mock/0');
    expect(container.textContent).toContain('track.mp3');
  });

  test('a decode error is reported, not left silent', async () => {
    await mount(h(AudioView, { source: handleSource('track-b'), name: 'track.mp3', revision: 0 }));
    const audio = container.querySelector('audio');
    expect(audio).not.toBeNull();
    await act(async () => {
      audio!.dispatchEvent(new Event('error'));
    });
    expect(container.querySelector('audio')).toBeNull();
    expect(container.textContent).toContain('Could not show track.mp3');
    expect(container.textContent).toContain('could not decode');
  });

  test('a source with no bytes reports the refusal', async () => {
    const empty: ByteSource = { id: 'none', url: null, loadBytes: null, mimeType: null };
    await mount(h(AudioView, { source: empty, name: 'track.mp3', revision: 0 }));
    expect(container.textContent).toContain('Could not show track.mp3');
  });
});
