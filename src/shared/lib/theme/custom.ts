/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * User-defined palettes: the validation boundary between a form (or a raw
 * `POST /api/settings`) and the CSS the shell paints.
 *
 * A palette id becomes a CSS selector and its eight colours become declarations,
 * so neither may be taken from the caller as-is. `validateCustomThemeDraft` is
 * the write path (a reason is returned, nothing is saved); `sanitizeCustomThemes`
 * is the read path (a stored row from another build is normalised, and an entry
 * that cannot be painted is dropped rather than allowed to break the sheet).
 *
 * Contrast is checked for NEW palettes only. A stored palette is not re-judged
 * here: a custom theme is the user's own choice, and silently deleting it
 * because a later rule raised the floor would be a data loss disguised as
 * validation.
 */

import type { ThemePalette, ThemeVariant } from '@kabmo-labs/kabmo-app-contracts/theme';
import { readSettingsBlob } from '@/shared/lib/settings/keys';
import { CUSTOM_THEME_PREFIX, DEFAULT_THEME_ID, THEMES, type ThemeId } from '@/shared/lib/theme/catalog';
import { parseHexColor, rgbaToHex } from '@/shared/lib/theme/color';
import { contrastBetween, MUTED_CONTRAST_FLOOR } from '@/shared/lib/theme/ink-scale';

/** The eight slots a custom palette owns, in the card's paint order. */
export const CUSTOM_THEME_SLOTS = [
  'canvas',
  'paper',
  'ink',
  'error',
  'success',
  'info',
  'warning',
  'meta',
] as const;

export type CustomThemeSlot = (typeof CUSTOM_THEME_SLOTS)[number];

export const CUSTOM_THEME_SLOT_LABELS: Record<CustomThemeSlot, string> = {
  canvas: 'Canvas',
  paper: 'Panel',
  ink: 'Ink',
  error: 'Error',
  success: 'Success',
  info: 'Info',
  warning: 'Warning',
  meta: 'Accent',
};

/** A project can reasonably own this many; an unbounded array is a payload. */
export const MAX_CUSTOM_THEMES = 100;
export const CUSTOM_THEME_NAME_MAX = 48;

/** `custom-` plus a slug-safe tail. The id is interpolated into CSS. */
const CUSTOM_ID = /^custom-[a-z0-9-]{1,64}$/;

export interface CustomThemeDraft extends Record<CustomThemeSlot, string> {
  name: string;
  variant: ThemeVariant;
}

export interface CustomThemeIssue {
  field: 'name' | 'variant' | CustomThemeSlot;
  message: string;
}

export type CustomThemeResult =
  | { ok: true; palette: ThemePalette }
  | { ok: false; issues: CustomThemeIssue[] };

/** A fresh draft in the shipped dark palette's shape, so every field is visible. */
export function emptyCustomThemeDraft(variant: ThemeVariant = 'dark'): CustomThemeDraft {
  const base = THEMES.find((theme) => theme.variant === variant) ?? THEMES[0];
  return {
    name: 'My theme',
    variant,
    canvas: base.canvas,
    paper: base.paper,
    ink: base.ink,
    error: base.error,
    success: base.success,
    info: base.info,
    warning: base.warning,
    meta: base.meta,
  };
}

/** The editable form for an existing palette. */
export function draftFromCustomTheme(palette: ThemePalette): CustomThemeDraft {
  return {
    name: palette.name,
    variant: palette.variant,
    canvas: palette.canvas,
    paper: palette.paper,
    ink: palette.ink,
    error: palette.error,
    success: palette.success,
    info: palette.info,
    warning: palette.warning,
    meta: palette.meta,
  };
}

/** `#abc`, `#aabbcc` and `#aabbccdd` normalised to an opaque `#aabbcc`, or null. */
export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const parsed = parseHexColor(value);
  return parsed ? rgbaToHex(parsed) : null;
}

/** A new id that cannot collide with a built-in and is safe in a selector. */
export function createCustomThemeId(): string {
  // `getRandomValues`, not `randomUUID`: the latter is secure-context only, and
  // a Kabmo on a plain-HTTP LAN address is a supported install.
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  }
  return `${CUSTOM_THEME_PREFIX}${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Validate a draft into a palette. `id` is passed only while EDITING, so the
 * same theme keeps its saved id; otherwise a fresh one is minted.
 */
export function validateCustomThemeDraft(draft: CustomThemeDraft, id?: string): CustomThemeResult {
  const issues: CustomThemeIssue[] = [];
  const name = draft.name.trim();
  if (name.length === 0) issues.push({ field: 'name', message: 'Give the theme a name.' });
  else if (name.length > CUSTOM_THEME_NAME_MAX) {
    issues.push({ field: 'name', message: `Keep the name under ${CUSTOM_THEME_NAME_MAX} characters.` });
  }
  if (draft.variant !== 'light' && draft.variant !== 'dark') {
    issues.push({ field: 'variant', message: 'Choose light or dark.' });
  }

  const colors = {} as Record<CustomThemeSlot, string>;
  for (const slot of CUSTOM_THEME_SLOTS) {
    const color = normalizeHexColor(draft[slot]);
    if (!color) {
      issues.push({ field: slot, message: `“${draft[slot] || 'empty'}” is not a hex colour.` });
      continue;
    }
    colors[slot] = color;
  }
  if (issues.length > 0) return { ok: false, issues };

  // The whole UI derives from ink over these two surfaces; a pair below AA
  // would ship a palette whose own body text cannot be read.
  for (const surface of ['paper', 'canvas'] as const) {
    if (contrastBetween(colors.ink, colors[surface]) < MUTED_CONTRAST_FLOOR) {
      issues.push({
        field: 'ink',
        message: `Ink must reach ${MUTED_CONTRAST_FLOOR}:1 against ${CUSTOM_THEME_SLOT_LABELS[surface].toLowerCase()}.`,
      });
    }
  }
  if (issues.length > 0) return { ok: false, issues };

  const themeId = id ?? createCustomThemeId();
  if (!CUSTOM_ID.test(themeId) || THEMES.some((theme) => theme.id === themeId)) {
    return { ok: false, issues: [{ field: 'name', message: 'That theme id is not available.' }] };
  }

  return {
    ok: true,
    palette: {
      id: themeId,
      name,
      family: 'custom',
      variant: draft.variant,
      ...colors,
    },
  };
}

/** One stored entry, normalised, with no contrast judgement (read path). */
function sanitizeStoredTheme(value: unknown): ThemePalette | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const id = record.id;
  if (typeof id !== 'string' || !CUSTOM_ID.test(id) || THEMES.some((theme) => theme.id === id)) return null;
  const name = typeof record.name === 'string' ? record.name.trim().slice(0, CUSTOM_THEME_NAME_MAX) : '';
  if (name.length === 0) return null;
  if (record.variant !== 'light' && record.variant !== 'dark') return null;

  const colors = {} as Record<CustomThemeSlot, string>;
  for (const slot of CUSTOM_THEME_SLOTS) {
    const color = normalizeHexColor(record[slot]);
    if (!color) return null;
    colors[slot] = color;
  }
  return { id: id as ThemePalette['id'], name, family: 'custom', variant: record.variant, ...colors };
}

/** The stored array, normalised. Invalid entries are dropped, duplicates collapsed. */
export function sanitizeCustomThemes(value: unknown): ThemePalette[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const themes: ThemePalette[] = [];
  for (const entry of value.slice(0, MAX_CUSTOM_THEMES)) {
    const theme = sanitizeStoredTheme(entry);
    if (!theme || seen.has(theme.id)) continue;
    seen.add(theme.id);
    themes.push(theme);
  }
  return themes;
}

/**
 * The WRITE path: every entry must be valid, so a direct API call cannot save a
 * theme that the reader would then silently drop. Contrast is enforced here as
 * well, because this is where the user (or a script) states the palette.
 */
export function validateCustomThemesForWrite(
  value: unknown,
): { ok: true; themes: ThemePalette[] } | { ok: false; error: string } {
  if (!Array.isArray(value)) return { ok: false, error: 'customThemes must be an array.' };
  if (value.length > MAX_CUSTOM_THEMES) {
    return { ok: false, error: `At most ${MAX_CUSTOM_THEMES} custom themes can be saved.` };
  }
  const seen = new Set<string>();
  const themes: ThemePalette[] = [];
  for (const [index, entry] of value.entries()) {
    const theme = sanitizeStoredTheme(entry);
    if (!theme) return { ok: false, error: `Custom theme ${index + 1} is not a valid palette.` };
    if (seen.has(theme.id)) return { ok: false, error: `Custom theme ${index + 1} repeats an id.` };
    const ink = contrastBetween(theme.ink, theme.paper);
    const inkOnCanvas = contrastBetween(theme.ink, theme.canvas);
    if (ink < MUTED_CONTRAST_FLOOR || inkOnCanvas < MUTED_CONTRAST_FLOOR) {
      return { ok: false, error: `Custom theme ${index + 1} has ink under ${MUTED_CONTRAST_FLOOR}:1.` };
    }
    seen.add(theme.id);
    themes.push(theme);
  }
  return { ok: true, themes };
}

/** The custom palettes a stored `app_settings` map carries. */
export function customThemesFromSettings(settings: Record<string, unknown> | null | undefined): ThemePalette[] {
  return sanitizeCustomThemes(readSettingsBlob(settings).customThemes);
}

/**
 * The selected id, kept only when it still names a palette this install can
 * paint. Deleting a theme on one device must not leave another device holding
 * an id that resolves to the default while the picker shows nothing selected.
 */
export function normalizeStoredThemeId(theme: unknown, customThemes: readonly ThemePalette[]): ThemeId {
  if (typeof theme === 'string') {
    if (THEMES.some((entry) => entry.id === theme)) return theme as ThemeId;
    if (customThemes.some((entry) => entry.id === theme)) return theme as ThemeId;
  }
  return DEFAULT_THEME_ID;
}
