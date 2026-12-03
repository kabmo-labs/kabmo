/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `applySettingsSideEffects`: announce what MOVED, and nothing else.
 *
 * The modal used to inline this chain, and two properties of it are invisible
 * until broken:
 *
 * - **an unrelated edit announces nothing** — a re-render caused by, say, the
 *   goal model must not churn every editor's font stack or every timeline's
 *   renderer;
 * - **the sidebar style is announced**, because the sidebar is visible BEHIND
 *   the settings modal — it is the one setting whose effect the user watches
 *   happen, and a missing announcement means the column keeps the old chrome
 *   until a reload.
 */

import { afterEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { applySettingsSideEffects } from '@/client/components/settings/apply-side-effects';
import { DEFAULT_SETTINGS } from '@/shared/lib/settings/defaults';
import { SIDEBAR_STYLE_CHANGED_EVENT } from '@/client/hooks/workspace/sidebar-style';
import { SESSION_LIST_LIMIT_CHANGED_EVENT } from '@/client/hooks/workspace/session-list-limit';
import { CHANGED_FILES_CHANGED_EVENT } from '@/client/hooks/chat/timeline/changed-files-setting';
import { EDITOR_FONT_CHANGED_EVENT } from '@/client/hooks/editor/font';
import { RIGHT_SIDE_HIDDEN_SCOPE_CHANGED_EVENT } from '@/client/hooks/workspace/right-side';
import type { SettingsState } from '@/shared/types';
import type { ThemePalette } from '@kabmo-labs/kabmo-app-contracts/theme';
import { registerCustomThemes } from '@/shared/lib/theme/catalog';
import { CUSTOM_THEME_STYLE_ELEMENT_ID } from '@/shared/lib/theme/css';

const originalWindow = globalThis.window;
const originalDocument = globalThis.document;
const originalCustomEvent = globalThis.CustomEvent;

/**
 * The side effects construct `CustomEvent`s, and happy-dom's `dispatchEvent`
 * rejects an event from another realm — so the DOM installed here brings its
 * own `CustomEvent` with it rather than reusing the runner's.
 */
function installDom() {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  target.window = win;
  target.document = win.document;
  target.CustomEvent = (win as unknown as Record<string, unknown>).CustomEvent;
  return win;
}

afterEach(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  target.window = originalWindow;
  target.document = originalDocument;
  target.CustomEvent = originalCustomEvent;
});

function state(overrides: Partial<SettingsState> = {}): SettingsState {
  return { ...DEFAULT_SETTINGS, ...overrides };
}

describe('applySettingsSideEffects', () => {
  test('announces the sidebar style so the column behind the modal redraws', () => {
    const win = installDom();
    const seen: unknown[] = [];
    win.addEventListener(SIDEBAR_STYLE_CHANGED_EVENT, (event) => seen.push((event as unknown as CustomEvent).detail));

    applySettingsSideEffects(state({ sidebarStyle: 'classic' }), state({ sidebarStyle: 'modern' }));

    expect(seen).toEqual(['modern']);
  });

  test('does not announce a style that did not move', () => {
    const win = installDom();
    const seen: unknown[] = [];
    win.addEventListener(SIDEBAR_STYLE_CHANGED_EVENT, (event) => seen.push((event as unknown as CustomEvent).detail));

    applySettingsSideEffects(state({ sidebarStyle: 'modern' }), state({ sidebarStyle: 'modern' }));

    expect(seen).toEqual([]);
  });

  test('announces the session list page size so the open list repaginates', () => {
    const win = installDom();
    const seen: unknown[] = [];
    win.addEventListener(SESSION_LIST_LIMIT_CHANGED_EVENT, (event) =>
      seen.push((event as unknown as CustomEvent).detail),
    );

    applySettingsSideEffects(
      state({ sidebarSessionLimit: 5 }),
      state({ sidebarSessionLimit: 25 }),
    );

    expect(seen).toEqual([25]);
  });

  test('does not announce a page size that did not move', () => {
    const win = installDom();
    const seen: unknown[] = [];
    win.addEventListener(SESSION_LIST_LIMIT_CHANGED_EVENT, (event) =>
      seen.push((event as unknown as CustomEvent).detail),
    );

    applySettingsSideEffects(
      state({ sidebarSessionLimit: 10 }),
      state({ sidebarSessionLimit: 10 }),
    );

    expect(seen).toEqual([]);
  });

  test('announces the changed-files toggle so the open timeline redraws', () => {
    const win = installDom();
    const seen: unknown[] = [];
    win.addEventListener(CHANGED_FILES_CHANGED_EVENT, (event) => seen.push((event as unknown as CustomEvent).detail));

    applySettingsSideEffects(state(), state({ showChangedFiles: false }));

    expect(seen).toEqual([false]);
  });

  test('announces the right-side scope so the side switches slots on the click', () => {
    const win = installDom();
    const seen: unknown[] = [];
    win.addEventListener(RIGHT_SIDE_HIDDEN_SCOPE_CHANGED_EVENT, (event) =>
      seen.push((event as unknown as CustomEvent).detail),
    );

    applySettingsSideEffects(
      state({ rightSideHiddenScope: 'session' }),
      state({ rightSideHiddenScope: 'global' }),
    );

    expect(seen).toEqual(['global']);
  });

  test('an unrelated edit announces nothing at all', () => {
    const win = installDom();
    const events: string[] = [];
    for (const name of [SIDEBAR_STYLE_CHANGED_EVENT, EDITOR_FONT_CHANGED_EVENT]) {
      win.addEventListener(name, () => events.push(name));
    }

    applySettingsSideEffects(state(), state({ goalDefaultBudget: 5000 }));

    expect(events).toEqual([]);
  });

  test('the surface material is written to the document, and only when it moves', () => {
    installDom();
    const root = globalThis.document.documentElement;

    applySettingsSideEffects(state({ surfaceStyle: 'classic' }), state({ surfaceStyle: 'glass' }));
    expect(root.getAttribute('data-surface')).toBe('glass');

    // Same value again: the attribute must survive an unrelated re-render
    // untouched (classic is written as the attribute's absence, so a stray
    // call would clear it).
    applySettingsSideEffects(state({ surfaceStyle: 'glass' }), state({ surfaceStyle: 'glass', goalDefaultBudget: 1 }));
    expect(root.getAttribute('data-surface')).toBe('glass');

    applySettingsSideEffects(state({ surfaceStyle: 'glass' }), state({ surfaceStyle: 'classic' }));
    expect(root.hasAttribute('data-surface')).toBe(false);
  });

  test('the hairline set is written to the document, and only when it moves', () => {
    installDom();
    const root = globalThis.document.documentElement;

    applySettingsSideEffects(state({ borderStyle: 'hairline' }), state({ borderStyle: 'borderless' }));
    expect(root.getAttribute('data-borders')).toBe('borderless');

    // Same value again: the attribute must survive an unrelated re-render
    // untouched (hairline is written as the attribute's absence, so a stray
    // call would clear it and repaint every separator).
    applySettingsSideEffects(state({ borderStyle: 'borderless' }), state({ borderStyle: 'borderless', goalDefaultBudget: 1 }));
    expect(root.getAttribute('data-borders')).toBe('borderless');

    applySettingsSideEffects(state({ borderStyle: 'borderless' }), state({ borderStyle: 'hairline' }));
    expect(root.hasAttribute('data-borders')).toBe(false);
  });

  test('the brand-mark style is written to the document, and only when it moves', () => {
    installDom();
    const root = globalThis.document.documentElement;

    applySettingsSideEffects(state({ iconStyle: 'monochrome' }), state({ iconStyle: 'color' }));
    expect(root.getAttribute('data-icon-style')).toBe('color');

    applySettingsSideEffects(state({ iconStyle: 'color' }), state({ iconStyle: 'color', goalDefaultBudget: 1 }));
    expect(root.getAttribute('data-icon-style')).toBe('color');

    applySettingsSideEffects(state({ iconStyle: 'color' }), state({ iconStyle: 'monochrome' }));
    expect(root.hasAttribute('data-icon-style')).toBe(false);
  });

  test('the editor font still announces when it moves', () => {
    const win = installDom();
    const seen: unknown[] = [];
    win.addEventListener(EDITOR_FONT_CHANGED_EVENT, (event) => seen.push((event as unknown as CustomEvent).detail));

    // Any family that is not the shipped default, or the value has not moved
    // and nothing is announced.
    applySettingsSideEffects(state(), state({ editorFont: 'JetBrains Mono' }));

    expect(seen).toEqual(['JetBrains Mono']);
  });
});


describe('custom palette side effects', () => {
  const custom: ThemePalette = {
    id: 'custom-side-effect-test',
    name: 'Side effect test',
    family: 'custom',
    variant: 'dark',
    canvas: '#101418',
    paper: '#14181e',
    ink: '#e6e8eb',
    error: '#ff6b6b',
    success: '#4ade80',
    info: '#60a5fa',
    warning: '#fbbf24',
    meta: '#a78bfa',
  };

  test('registers a saved palette before the theme is written, and injects its block', () => {
    installDom();
    applySettingsSideEffects(
      state({ theme: 'paper', customThemes: [] }),
      state({ theme: custom.id as SettingsState['theme'], customThemes: [custom] }),
    );
    expect(globalThis.document.documentElement.dataset.theme).toBe(custom.id);
    const style = globalThis.document.getElementById(CUSTOM_THEME_STYLE_ELEMENT_ID);
    expect(style?.textContent).toContain('--theme-canvas: #101418');
    expect(style?.textContent).toContain(`html[data-theme="${custom.id}"]`);
    // Reset the module table so a later test does not resolve this palette.
    registerCustomThemes([]);
  });

  test('switching to a built-in removes the custom block', () => {
    installDom();
    applySettingsSideEffects(
      state({ theme: custom.id as SettingsState['theme'], customThemes: [custom] }),
      state({ theme: 'paper', customThemes: [custom] }),
    );
    expect(globalThis.document.documentElement.dataset.theme).toBe('paper');
    expect(globalThis.document.getElementById(CUSTOM_THEME_STYLE_ELEMENT_ID)).toBeNull();
    registerCustomThemes([]);
  });
});
