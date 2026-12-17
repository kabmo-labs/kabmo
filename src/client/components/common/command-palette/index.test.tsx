/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The palette's interaction: focus, filtering, arrow keys, Enter and Escape.
 *
 * The rows themselves are built in `use-palette-items`; what this covers is the
 * contract a user feels — the field takes focus, a command WITHOUT a chord is
 * still listed, and Enter runs the highlighted row rather than the first one.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { CommandPalette } from '@/client/components/common/command-palette';
import { closePalette, openPalette, paletteState } from '@/client/lib/commands/overlays';
import { registerCommand } from '@/client/lib/commands/registry';
import { setPluginCommands } from '@/client/lib/commands/keymap';
import { clearComposerWriter, composerState, setComposerState } from '@/client/lib/plugins/composer-bridge';

let container: HTMLElement;
let dispose: (() => void) | null = null;
// Bun defines no `KeyboardEvent`; the happy-dom window does, and its events are
// the ones its own nodes dispatch.
let dom: Window;

function mount() {
  act(() => render(h(CommandPalette, {}), container));
}

// The palette portals to `<body>`, so the rows are not inside the mount point.
function field(): HTMLInputElement {
  return document.body.querySelector('input[role="combobox"]') as HTMLInputElement;
}

function rows(): string[] {
  return [...document.body.querySelectorAll('[role="option"]')].map((row) => row.textContent ?? '');
}

function type(value: string) {
  const input = field();
  input.value = value;
  act(() => {
    input.dispatchEvent(new dom.Event('input', { bubbles: true }) as unknown as Event);
  });
}

function press(key: string) {
  act(() => {
    field().dispatchEvent(new dom.KeyboardEvent('keydown', { key, bubbles: true }) as unknown as Event);
  });
}

beforeEach(() => {
  dom = new Window({ url: 'http://localhost' });
  installDomGlobals(dom);
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  closePalette();
  dispose?.();
  dispose = null;
  setPluginCommands([]);
  restoreDomGlobals();
});

afterAll(() => {
  restoreDomGlobals();
});

describe('CommandPalette', () => {
  test('takes focus on open and lists the catalog', () => {
    openPalette('commands');
    mount();

    expect(document.activeElement).toBe(field());
    expect(rows().join('\n')).toContain('Show All Commands');
  });

  test('lists a command that has no chord', () => {
    setPluginCommands([{ id: 'test.hello', title: 'Hello', category: 'Plugin' }]);
    dispose = registerCommand('test.hello', () => {});
    openPalette('commands');
    mount();

    expect(rows().join('\n')).toContain('Hello');
  });

  test('Enter runs the highlighted row, not the first one', () => {
    const ran: string[] = [];
    setPluginCommands([{ id: 'test.hello', title: 'Hello', category: 'Plugin' }]);
    dispose = registerCommand('test.hello', () => {
      ran.push('hello');
    });
    openPalette('commands');
    mount();

    type('hello');
    press('Enter');

    expect(ran).toEqual(['hello']);
    expect(paletteState().open).toBe(false);
  });

  test('Escape closes without running anything', () => {
    const ran: string[] = [];
    setPluginCommands([{ id: 'test.hello', title: 'Hello', category: 'Plugin' }]);
    dispose = registerCommand('test.hello', () => {
      ran.push('hello');
    });
    openPalette('commands');
    mount();

    press('Escape');

    expect(ran).toEqual([]);
    expect(paletteState().open).toBe(false);
  });

  test('prompts mode searches prompt history and inserts the chosen prompt into the composer', async () => {
    const nativeFetch = Bun.fetch;
    const calls: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      calls.push(String(input));
      return Response.json({
        records: [
          { id: 7, sessionId: 's2', text: 'Fix the streaming parser', createdAt: 2, sessionTitle: 'Parser work', workspaceName: 'kabmo' },
          { id: 3, sessionId: 's1', text: 'Update the docs', createdAt: 1, sessionTitle: null, workspaceName: null },
        ],
      });
    }) as unknown as typeof fetch;
    const before = composerState();
    let inserted = '';
    let focused = 0;
    setComposerState(before, {
      set: (text) => { inserted = text; },
      insert: () => {},
      focus: () => { focused += 1; },
    });
    try {
      openPalette('prompts');
      mount();
      for (let index = 0; index < 4; index += 1) await act(async () => {});
      expect(calls.some((call) => call.includes('/api/chat/prompt-history?records=1'))).toBe(true);
      expect(rows().join('\n')).toContain('Fix the streaming parser');
      expect(rows().join('\n')).toContain('Parser work · kabmo');

      type('parser');
      press('Enter');

      expect(inserted).toBe('Fix the streaming parser');
      expect(focused).toBe(1);
      expect(paletteState().open).toBe(false);
    } finally {
      globalThis.fetch = nativeFetch;
      setComposerState(before);
      clearComposerWriter();
    }
  });

  test('a question-mark prefix opens prompt history from the commands palette', async () => {
    const nativeFetch = Bun.fetch;
    globalThis.fetch = (async () => Response.json({
      records: [{ id: 1, sessionId: 's1', text: 'Explain the deploy script', createdAt: 1, sessionTitle: null, workspaceName: null }],
    })) as unknown as typeof fetch;
    try {
      openPalette('commands');
      mount();
      type('?deploy');
      for (let index = 0; index < 4; index += 1) await act(async () => {});
      expect(rows().join('\n')).toContain('Explain the deploy script');
    } finally {
      globalThis.fetch = nativeFetch;
    }
  });
});
