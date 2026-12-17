/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { EN_MESSAGES } from '@/shared/lib/i18n/messages/en';
import { ID_MESSAGES } from '@/shared/lib/i18n/messages/id';
import { resolveLocale, translate } from '@/shared/lib/i18n';

describe('i18n catalogs', () => {
  test('every English key has a non-empty Indonesian translation', () => {
    const missing = Object.keys(EN_MESSAGES).filter(
      (key) => !ID_MESSAGES[key as keyof typeof EN_MESSAGES]?.trim(),
    );
    expect(missing).toEqual([]);
  });

  test('the Indonesian catalog has no keys absent from English', () => {
    const extra = Object.keys(ID_MESSAGES).filter((key) => !(key in EN_MESSAGES));
    expect(extra).toEqual([]);
  });

  test('translate interpolates named params and preserves unknown placeholders', () => {
    expect(translate('en', 'settings.reloading')).toBe('Reloading…');
    expect(translate('id', 'settings.reloading')).toBe('Memuat ulang…');
    expect(translate('en', 'settings.searchPlaceholder', { unused: 1 })).toBe('Search settings');
  });

  test('resolveLocale falls back to English for unknown or missing values', () => {
    expect(resolveLocale('id')).toBe('id');
    expect(resolveLocale('fr')).toBe('en');
    expect(resolveLocale(undefined)).toBe('en');
  });
});
