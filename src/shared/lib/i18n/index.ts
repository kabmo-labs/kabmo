/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Pure message lookup shared by server and client.
 *
 * `translate` never evaluates code and never consults the DOM. Locale state
 * lives in the settings snapshot; callers that render pass their active locale
 * (client components use `useT()`), so a pure helper stays testable.
 */
import { EN_MESSAGES, type MessageKey } from '@/shared/lib/i18n/messages/en';
import { ID_MESSAGES } from '@/shared/lib/i18n/messages/id';
import type { LocaleId } from '@/shared/lib/i18n/locales';

export { DEFAULT_LOCALE, LOCALE_IDS, LOCALE_OPTIONS, resolveLocale, type LocaleId, type LocaleOption } from '@/shared/lib/i18n/locales';
export { EN_MESSAGES, ID_MESSAGES, type MessageKey };

const CATALOGS: Record<LocaleId, Record<string, string>> = {
  en: EN_MESSAGES,
  id: ID_MESSAGES,
};

export type MessageParams = Record<string, string | number>;

/** Look up one key in `locale`, falling back to English for safety at runtime. */
export function translate(locale: LocaleId, key: MessageKey, params?: MessageParams): string {
  const template = CATALOGS[locale]?.[key] ?? EN_MESSAGES[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}
