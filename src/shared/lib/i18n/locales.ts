/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The locales @kabmo-labs/kabmo ships a message catalog for. */
export const LOCALE_IDS = ['en', 'id'] as const;

export type LocaleId = (typeof LOCALE_IDS)[number];

export const DEFAULT_LOCALE: LocaleId = 'en';

export interface LocaleOption {
  id: LocaleId;
  label: string;
  hint: string;
}

export const LOCALE_OPTIONS: readonly LocaleOption[] = [
  { id: 'en', label: 'English', hint: 'Default' },
  { id: 'id', label: 'Bahasa Indonesia', hint: 'Indonesian' },
];

/** Coerce a stored or unknown value to a shipped locale. */
export function resolveLocale(value: unknown): LocaleId {
  return value === 'id' ? 'id' : DEFAULT_LOCALE;
}
