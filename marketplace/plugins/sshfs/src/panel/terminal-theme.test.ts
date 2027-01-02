/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The ghostty palette is read from the host's theme variables; missing vars
 * fall back to hex so the WASM config never gets an empty color.
 */

import { describe, expect, test } from 'bun:test';
import { terminalThemeFromStyle, type CssVariables } from './terminal-theme';

function style(vars: Record<string, string>): CssVariables {
  return { getPropertyValue: (name) => vars[name] ?? '' };
}

describe('terminalThemeFromStyle', () => {
  test('maps host theme variables onto the ghostty palette', () => {
    const theme = terminalThemeFromStyle(
      style({
        '--theme-paper': '#faf8f3',
        '--theme-ink': '#141310',
        '--theme-meta': '#4f46e5',
        '--theme-ink-25': '#c1bfba',
        '--theme-error': '#c8321e',
        '--theme-success': '#047857',
        '--theme-info': '#0284c7',
        '--theme-error-text': '#b01e0b',
      }),
    );
    expect(theme.background).toBe('transparent');
    expect(theme.foreground).toBe('#141310');
    expect(theme.cursor).toBe('#4f46e5');
    expect(theme.cursorAccent).toBe('#faf8f3');
    expect(theme.selectionBackground).toBe('#c1bfba');
    expect(theme.red).toBe('#c8321e');
    expect(theme.green).toBe('#047857');
    expect(theme.blue).toBe('#0284c7');
    expect(theme.brightRed).toBe('#b01e0b');
  });

  test('every slot is opaque hex or the transparent ground', () => {
    const theme = terminalThemeFromStyle(style({}));
    for (const [slot, value] of Object.entries(theme)) {
      if (slot === 'background') expect(value).toBe('transparent');
      else expect(value).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  test('blank theme variables fall back instead of emitting empty colors', () => {
    const theme = terminalThemeFromStyle(style({ '--theme-ink': '   ', '--theme-info': '' }));
    expect(theme.foreground).toMatch(/^#[0-9a-f]{6}$/i);
    expect(theme.blue).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
