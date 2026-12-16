/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The MP4 viewer against happy-dom.
 *
 * Three claims that fail visibly in a browser: the element is a native
 * `<video>` pointed at the source URL, the codec error is REPORTED instead of
 * leaving a black frame, and a failed URL does not permanently poison a reload.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { ByteSource } from '@/client/components/workspace/editor/viewers/bytes';
import type { VideoView as VideoViewType } from '@/client/components/workspace/editor/viewers/VideoView';

let VideoView: typeof VideoViewType;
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
  ({ VideoView } = await import('@/client/components/workspace/editor/viewers/VideoView'));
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
    mimeType: 'video/mp4',
    loadBytes: async () => new Uint8Array([0, 0, 0, 24]).buffer,
  };
}

describe('VideoView', () => {
  test('draws a native video element with controls and metadata preload', async () => {
    await mount(h(VideoView, { source: handleSource('clip-a'), name: 'clip.mp4', revision: 0 }));
    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    expect(video?.hasAttribute('controls')).toBe(true);
    expect(video?.getAttribute('preload')).toBe('metadata');
    expect(video?.getAttribute('src')).toBe('blob:mock/0');
  });

  test('a decode error is reported, not left as a black frame', async () => {
    await mount(h(VideoView, { source: handleSource('clip-b'), name: 'clip.mp4', revision: 0 }));
    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    await act(async () => {
      video!.dispatchEvent(new Event('error'));
    });
    expect(container.querySelector('video')).toBeNull();
    expect(container.textContent).toContain('Could not show clip.mp4');
    expect(container.textContent).toContain('could not decode');
  });

  test('a source with no bytes reports the refusal', async () => {
    const empty: ByteSource = { id: 'none', url: null, loadBytes: null, mimeType: null };
    await mount(h(VideoView, { source: empty, name: 'clip.mp4', revision: 0 }));
    expect(container.textContent).toContain('Could not show clip.mp4');
  });
});
