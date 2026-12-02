/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import type { ThemePalette } from '@kabmo-labs/kabmo-app-contracts/theme';
import {
  MAX_CUSTOM_THEMES,
  normalizeStoredThemeId,
  customThemesFromSettings,
  draftFromCustomTheme,
  emptyCustomThemeDraft,
  normalizeHexColor,
  sanitizeCustomThemes,
  validateCustomThemeDraft,
  validateCustomThemesForWrite,
} from '@/shared/lib/theme/custom';

const PALETTE: ThemePalette = {
  id: 'custom-test-theme',
  name: 'Test theme',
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

function draft() {
  return { ...draftFromCustomTheme(PALETTE) };
}

describe('custom theme colours', () => {
  test('normalises every accepted hex notation to opaque #rrggbb', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor('  #aabbcc  ')).toBe('#aabbcc');
    expect(normalizeHexColor('#aabbccdd')).toBe('#aabbcc');
    expect(normalizeHexColor('rebeccapurple')).toBeNull();
    expect(normalizeHexColor(42)).toBeNull();
  });
});

describe('validateCustomThemeDraft', () => {
  test('returns a palette with a custom id and the trimmed name', () => {
    const result = validateCustomThemeDraft({ ...draft(), name: '  My theme  ' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.palette.name).toBe('My theme');
    expect(result.palette.family).toBe('custom');
    expect(result.palette.id.startsWith('custom-')).toBe(true);
    expect(result.palette.canvas).toBe('#101418');
  });

  test('keeps an existing id while editing', () => {
    const result = validateCustomThemeDraft(draft(), PALETTE.id);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.palette.id).toBe(PALETTE.id);
  });

  test('names the field that is not a hex colour', () => {
    const result = validateCustomThemeDraft({ ...draft(), paper: 'dark' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((issue) => issue.field)).toContain('paper');
  });

  test('refuses a palette whose own body text cannot read', () => {
    const result = validateCustomThemeDraft({ ...draft(), ink: '#121212', paper: '#101010' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((issue) => issue.field === 'ink')).toBe(true);
  });

  test('refuses an id that is not a custom id or collides with a built-in', () => {
    expect(validateCustomThemeDraft(draft(), 'paper').ok).toBe(false);
    expect(validateCustomThemeDraft(draft(), 'custom-ok").x').ok).toBe(false);
  });

  test('a fresh draft starts from a palette of the chosen variant and validates', () => {
    const light = emptyCustomThemeDraft('light');
    expect(light.variant).toBe('light');
    expect(validateCustomThemeDraft(light).ok).toBe(true);
  });
});

describe('stored custom themes', () => {
  test('drops entries a later build could not paint, keeps the rest', () => {
    const themes = sanitizeCustomThemes([
      PALETTE,
      { ...PALETTE, id: 'paper' },
      { ...PALETTE, id: 'custom-duplicate' },
      { ...PALETTE, id: 'custom-duplicate' },
      { ...PALETTE, canvas: 'not-a-colour' },
      null,
    ]);
    expect(themes.map((theme) => theme.id)).toEqual([PALETTE.id, 'custom-duplicate']);
  });

  test('normalises stored colours and caps the list', () => {
    const many = Array.from({ length: MAX_CUSTOM_THEMES + 5 }, (_, index) => ({
      ...PALETTE,
      id: `custom-${index}`,
      canvas: '#FFF',
    }));
    const themes = sanitizeCustomThemes(many);
    expect(themes.length).toBe(MAX_CUSTOM_THEMES);
    expect(themes[0].canvas).toBe('#ffffff');
  });

  test('returns an empty list for a value that is not an array', () => {
    expect(sanitizeCustomThemes(null)).toEqual([]);
    expect(sanitizeCustomThemes({})).toEqual([]);
  });

  test('reads the array out of the settings blob', () => {
    const themes = customThemesFromSettings({
      kabmo_settings: { customThemes: [PALETTE] },
    });
    expect(themes.map((theme) => theme.id)).toEqual([PALETTE.id]);
  });
});

describe('validateCustomThemesForWrite', () => {
  test('accepts a normalised array', () => {
    const result = validateCustomThemesForWrite([{ ...PALETTE, meta: '#ABC' }]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.themes[0].meta).toBe('#aabbcc');
  });

  test('refuses a non-array, a duplicate id and a repeated entry', () => {
    expect(validateCustomThemesForWrite({})).toMatchObject({ ok: false });
    expect(validateCustomThemesForWrite([PALETTE, PALETTE])).toMatchObject({ ok: false });
  });

  test('refuses a palette below the contrast floor', () => {
    expect(validateCustomThemesForWrite([{ ...PALETTE, ink: '#121212', paper: '#101010' }])).toMatchObject({
      ok: false,
    });
  });
});


describe('normalizeStoredThemeId', () => {
  test('keeps a built-in or a saved custom id, replaces a vanished one', () => {
    expect(normalizeStoredThemeId('paper', [PALETTE])).toBe('paper');
    expect(normalizeStoredThemeId(PALETTE.id, [PALETTE])).toBe(PALETTE.id as `custom-${string}`);
    expect(normalizeStoredThemeId('custom-deleted', [PALETTE])).toBe('paper');
    expect(normalizeStoredThemeId(null, [])).toBe('paper');
  });
});
