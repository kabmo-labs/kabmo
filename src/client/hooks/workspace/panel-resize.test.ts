/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The live-resize contract behind the editor width modes.
 *
 * Two facts a mode toggle depends on, and both were defects:
 *
 * - a panel must follow the group instantly while its area or the mode is
 *   moving (a CSS transition re-targeted on every observer tick lagged the
 *   container, and the filler handed the difference back);
 * - a drag in compact/full view commits the RIGHT panel only, because the
 *   editor's width there is the leftover, not a choice.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { readPanelWidths, useSnapResize } from '@/client/hooks/workspace/panel-resize';
import type { PanelImperativeHandle } from '@/client/components/layout/desktop-layout/resizer';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;
let snap: boolean | null = null;

function Probe({ available, chatHidden }: { available: number | null; chatHidden: boolean }) {
  snap = useSnapResize(available, chatHidden);
  return h('div', null, String(snap));
}

async function show(available: number | null, chatHidden: boolean): Promise<void> {
  await act(async () => {
    render(h(Probe, { available, chatHidden }), container);
  });
}

/** A panel ref answering the size a drag would have landed. */
function sized(px: number | null) {
  return {
    current: {
      resize: () => {},
      getSize: () => (px === null ? null : { inPixels: px }),
    },
  } as unknown as { current: PanelImperativeHandle | null };
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
  }
  snap = null;
});

afterAll(() => {
  restoreDomGlobals();
});

describe('useSnapResize', () => {
  test('stable values animate; a moved area or mode snaps', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);

    await show(600, false);
    expect(snap).toBe(false);
    await show(600, false);
    expect(snap).toBe(false);

    // The group's area moved (a sibling column animating, a window resize).
    await show(700, false);
    expect(snap).toBe(true);
    await show(700, false);
    expect(snap).toBe(false);

    // Compact/full view changed the paired caps with the area unchanged.
    await show(700, true);
    expect(snap).toBe(true);
    await show(700, true);
    expect(snap).toBe(false);
  });
});

describe('readPanelWidths', () => {
  const base = {
    available: 1000,
    chatHidden: false,
    editorWidthMode: 'editor' as const,
    shownRightPanel: 'files',
  };

  test('both panels commit their px and their share of the measured area', () => {
    expect(
      readPanelWidths({ ...base, editorPanelRef: sized(400), rightPanelRef: sized(300) }),
    ).toEqual({
      editor: { px: 400, fraction: 0.4 },
      right: { files: { px: 300, fraction: 0.3 } },
    });
  });

  test('with the chat hidden the editor is leftover width, never committed', () => {
    const patch = readPanelWidths({
      ...base,
      chatHidden: true,
      editorPanelRef: sized(900),
      rightPanelRef: sized(300),
    });
    expect(patch.editor).toBeUndefined();
    expect(patch.right).toEqual({ files: { px: 300, fraction: 0.3 } });
  });

  test('a collapsed panel contributes no width', () => {
    expect(readPanelWidths({ ...base, editorPanelRef: sized(0), rightPanelRef: sized(null) })).toEqual({});
  });

  test('before the area is measured only the px fallback is stored', () => {
    expect(
      readPanelWidths({ ...base, available: null, editorPanelRef: sized(400), rightPanelRef: sized(300) }),
    ).toEqual({ editor: { px: 400 }, right: { files: { px: 300 } } });
  });
});
