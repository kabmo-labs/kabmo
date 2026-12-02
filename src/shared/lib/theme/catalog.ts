/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The theme catalog: every palette Kabmo can paint, the lookups the whole
 * app resolves a stored theme id through, and the light/dark verdict that used
 * to be re-derived by hand in four places (`hooks/ui/theme.ts`,
 * `code/shiki-themes.ts`, `markdown/mermaid.ts`, `server/plugins/ssr.ts`) — each
 * with its own hardcoded id list that a new theme would have silently missed.
 *
 * Pure data plus pure functions: no DOM, no CSS, no server imports, so the
 * client, the SSR shell and the tests all read the same catalog.
 */

import type { ThemePalette, ThemeSwatch } from '@kabmo-labs/kabmo-app-contracts/theme';
import { KABMO_PALETTES } from '@/shared/lib/theme/palettes/kabmo';
import { DARK_PALETTES } from '@/shared/lib/theme/palettes/dark';
import { DARK_EXTENDED_PALETTES } from '@/shared/lib/theme/palettes/dark-extended';
import { LIGHT_PALETTES } from '@/shared/lib/theme/palettes/light';
import { LIGHT_EXTENDED_PALETTES } from '@/shared/lib/theme/palettes/light-extended';

/** The shipped default, and the fallback for any id the catalog does not know. */
export const DEFAULT_THEME_ID = 'paper';

/** The prefix every user-defined palette id carries. */
export const CUSTOM_THEME_PREFIX = 'custom-';

/** A user-defined palette id. Validated before it reaches CSS (see `custom.ts`). */
export type CustomThemeId = `${typeof CUSTOM_THEME_PREFIX}${string}`;

/** Every BUILT-IN id, as a literal union. */
export type BuiltinThemeId =
  | (typeof KABMO_PALETTES)[number]['id']
  | (typeof LIGHT_PALETTES)[number]['id']
  | (typeof LIGHT_EXTENDED_PALETTES)[number]['id']
  | (typeof DARK_PALETTES)[number]['id']
  | (typeof DARK_EXTENDED_PALETTES)[number]['id'];

/**
 * Every id the app can paint, including a saved custom palette.
 * `SettingsState.theme` is typed with it, so a built-in typo is still a compile
 * error while a custom id remains a runtime value narrowed by `resolveTheme`.
 */
export type ThemeId = BuiltinThemeId | CustomThemeId;

const ALL_PALETTES = [
  ...KABMO_PALETTES,
  ...LIGHT_PALETTES,
  ...LIGHT_EXTENDED_PALETTES,
  ...DARK_PALETTES,
  ...DARK_EXTENDED_PALETTES,
];

const BY_ID: Record<string, ThemePalette | undefined> = Object.fromEntries(
  ALL_PALETTES.map((theme) => [theme.id, theme]),
);

const DEFAULT_PALETTE: ThemePalette = KABMO_PALETTES[0];

/**
 * Every palette, in appearance-grid order: Kabmo's own three first (the
 * ones an existing install is already using), then each ported family with its
 * light and dark entry adjacent.
 *
 * Pairing is by family key rather than by array index, so a re-port that
 * updates one variant of a family cannot silently shift every pair after it.
 */
export const THEMES: readonly ThemePalette[] = (() => {
  const families = new Map<string, ThemePalette[]>();
  for (const palette of [
    ...LIGHT_PALETTES,
    ...DARK_PALETTES,
    ...LIGHT_EXTENDED_PALETTES,
    ...DARK_EXTENDED_PALETTES,
  ]) {
    const group = families.get(palette.family);
    if (group) group.push(palette);
    else families.set(palette.family, [palette]);
  }
  return [...KABMO_PALETTES, ...[...families.values()].flat()];
})();

/**
 * The user-defined palettes, registered from the stored settings.
 *
 * A module-level table rather than a parameter on every resolver: `resolveTheme`
 * already had 33 callers across the client, the SSR shell, the OS shells and
 * the mermaid hydrator, and threading a second argument through all of them
 * would be a second source of truth that one caller forgets. The table is
 * replaced as a whole, so a concurrent read sees the previous list or the new
 * one, never a partial merge.
 */
let CUSTOM_BY_ID = new Map<string, ThemePalette>();

/**
 * Replace the custom palette table. Callers sanitize first
 * (`customThemesFromSettings`), so an id or colour that reaches CSS has already
 * passed the validator.
 */
export function registerCustomThemes(themes: readonly ThemePalette[]): void {
  CUSTOM_BY_ID = new Map(
    themes.filter((theme) => theme.id.startsWith(CUSTOM_THEME_PREFIX)).map((theme) => [theme.id, theme]),
  );
}

/** True for an id a user-defined palette may carry. */
export function isCustomThemeId(id: string | null | undefined): id is CustomThemeId {
  return typeof id === 'string' && id.startsWith(CUSTOM_THEME_PREFIX);
}

interface ResolvedPalette {
  palette: ThemePalette;
  custom: boolean;
}

/**
 * The palette AND whether it came from the user table. `resolveTheme` needs the
 * second fact only for the fallback decision, but the CSS writer needs it to
 * know whether to emit a dynamic block.
 */
export function resolveThemeEntry(id: string | undefined | null): ResolvedPalette {
  const builtin = id ? BY_ID[id] : undefined;
  if (builtin) return { palette: builtin, custom: false };
  const custom = id ? CUSTOM_BY_ID.get(id) : undefined;
  if (custom) return { palette: custom, custom: true };
  return { palette: DEFAULT_PALETTE, custom: false };
}

/**
 * Resolve a stored theme id to a palette the catalog can actually paint.
 *
 * A settings row can name a theme this build no longer ships — a downgrade, the
 * `noir` alias that was byte-identical to `one-dark-pro-soft`, or a custom
 * palette the user deleted on another device. Every reader goes through here,
 * so an unknown id renders the default instead of an unstyled page.
 */
export function resolveTheme(id: string | undefined | null): ThemePalette {
  return resolveThemeEntry(id).palette;
}

export function isDarkTheme(id: string | undefined | null): boolean {
  return resolveTheme(id).variant === 'dark';
}

/**
 * The catalog's own id for `id`, falling back to the default.
 *
 * The single narrowing point between a runtime string (a stored setting, a
 * button's payload) and `ThemeId`: every palette's `id` is one of the union's
 * members by construction, which is the fact the cast asserts.
 */
export function resolveThemeId(id: string | undefined | null): ThemeId {
  return resolveTheme(id).id as ThemeId;
}

/** The eight slots a palette card shows, in paint order. */
export const THEME_SWATCHES: readonly ThemeSwatch[] = [
  { key: 'canvas', label: 'Canvas' },
  { key: 'paper', label: 'Surface' },
  { key: 'ink', label: 'Ink' },
  { key: 'error', label: 'Error' },
  { key: 'success', label: 'Success' },
  { key: 'info', label: 'Info' },
  { key: 'warning', label: 'Warning' },
  { key: 'meta', label: 'Accent' },
];
