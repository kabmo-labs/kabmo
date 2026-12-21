/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The client's one locale reader and writer.
 *
 * The stored preference is `uiLocale` in the settings blob. `applyDocumentLocale`
 * is the only writer of `<html lang>` and the one event consumers subscribe to,
 * mirroring `applyDocumentTheme` so a component that needs translated labels
 * repaints on the click without a reload.
 */
import { useCallback, useEffect, useState } from 'preact/hooks';
import { readKabmoSetting } from '@/shared/lib/settings/client';
import {
  resolveLocale,
  translate,
  type LocaleId,
  type MessageKey,
  type MessageParams,
} from '@/shared/lib/i18n';

export const LOCALE_CHANGED_EVENT = 'omp:locale-changed';

/** Apply one locale to the document and announce it to subscribers. */
export function applyDocumentLocale(value?: unknown): LocaleId {
  const locale = resolveLocale(value ?? readKabmoSetting('uiLocale'));
  if (typeof document !== 'undefined') document.documentElement.lang = locale;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCALE_CHANGED_EVENT, { detail: locale }));
  }
  return locale;
}

/** Boot-time repair of `<html lang>` from the stored preference. */
export function initDocumentLocale(): void {
  applyDocumentLocale(readKabmoSetting('uiLocale'));
}

/** Current locale, re-rendered on `applyDocumentLocale`. */
export function useLocale(): LocaleId {
  const [locale, setLocale] = useState<LocaleId>(() =>
    resolveLocale(readKabmoSetting('uiLocale')),
  );
  useEffect(() => {
    const win = globalThis.window;
    const sync = (event?: Event) => {
      const detail = event && 'detail' in event ? (event as CustomEvent<unknown>).detail : undefined;
      setLocale(resolveLocale(detail ?? readKabmoSetting('uiLocale')));
    };
    sync();
    window.addEventListener(LOCALE_CHANGED_EVENT, sync);
    return () => win.removeEventListener(LOCALE_CHANGED_EVENT, sync);
  }, []);
  return locale;
}

export type Translator = (key: MessageKey, params?: MessageParams) => string;

/** Stable translator for the active locale. */
export function useT(): Translator {
  const locale = useLocale();
  return useCallback((key, params) => translate(locale, key, params), [locale]);
}
