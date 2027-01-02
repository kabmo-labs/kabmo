/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The SSH terminal's ghostty-web palette, font and scrollback settings.
 *
 * ghostty-web resolves ANSI colors when the WASM terminal is created and
 * rejects `rgba()` in its palette config, so every slot is an opaque hex from
 * the host's theme variables; `TerminalView` rebuilds on palette changes.
 */

import type { ITheme } from 'ghostty-web';

/** Same size and face order as the host terminal panel. */
export const TERMINAL_FONT_SIZE = 12;
export const TERMINAL_FONT_FAMILY =
  "'Fira Code', 'FiraCode Nerd Font Mono', 'JetBrainsMono Nerd Font', 'Hack Nerd Font', 'Kabmo Nerd Symbols', ui-monospace, SFMono-Regular, Menlo, Monaco, 'Courier New', monospace";

/** Ghostty counts scrollback in cell bytes, not lines; ~8 MB is 5,000 lines at 100 columns. */
export const TERMINAL_SCROLLBACK_BYTES = 5000 * 100 * 16;

export interface CssVariables {
  getPropertyValue(name: string): string;
}

function color(style: CssVariables, name: string, fallback: string): string {
  return style.getPropertyValue(name).trim() || fallback;
}

export function terminalThemeFromStyle(style: CssVariables): ITheme {
  const paper = color(style, '--theme-paper', '#faf8f3');
  const ink = color(style, '--theme-ink', '#141310');
  return {
    background: 'transparent',
    foreground: ink,
    cursor: color(style, '--theme-meta', ink),
    cursorAccent: paper,
    selectionBackground: color(style, '--theme-ink-25', '#c1bfba'),
    selectionForeground: ink,
    black: color(style, '--theme-ink-20', '#cccac6'),
    red: color(style, '--theme-error', '#c8321e'),
    green: color(style, '--theme-success', '#047857'),
    yellow: color(style, '--theme-warning', '#c2410c'),
    blue: color(style, '--theme-info', '#0284c7'),
    magenta: color(style, '--theme-meta', '#4f46e5'),
    cyan: color(style, '--theme-info', '#0284c7'),
    white: color(style, '--theme-ink-75', '#4e4c49'),
    brightBlack: color(style, '--theme-ink-50', '#878682'),
    brightRed: color(style, '--theme-error-text', '#c8321e'),
    brightGreen: color(style, '--theme-success-text', '#047857'),
    brightYellow: color(style, '--theme-warning-text', '#c2410c'),
    brightBlue: color(style, '--theme-info-text', '#0274af'),
    brightMagenta: color(style, '--theme-meta-text', '#4f46e5'),
    brightCyan: color(style, '--theme-info-text', '#0274af'),
    brightWhite: color(style, '--theme-ink-90', '#2b2a27'),
  };
}

export function currentTerminalTheme(): ITheme {
  return terminalThemeFromStyle(getComputedStyle(document.documentElement));
}
