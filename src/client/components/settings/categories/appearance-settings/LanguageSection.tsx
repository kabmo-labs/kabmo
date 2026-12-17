/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { Languages } from 'lucide-preact';
import type { SettingsState } from '@/shared/types';
import { LOCALE_OPTIONS, resolveLocale } from '@/shared/lib/i18n';
import { SearchSelect } from '@/client/components/common/search-select';
import { useT } from '@/client/hooks/ui/locale';

interface LanguageSectionProps {
  settings: SettingsState;
  onUpdate: (updater: Partial<SettingsState> | ((prev: SettingsState) => SettingsState)) => void;
}

/** Settings → Appearance → Language. */
export function LanguageSection({ settings, onUpdate }: LanguageSectionProps) {
  const t = useT();
  const current = resolveLocale(settings.uiLocale);
  const options = LOCALE_OPTIONS.map((option) => ({
    value: option.id,
    label: option.id === 'id' ? t('appearance.language.indonesian') : t('appearance.language.english'),
    hint: option.id === 'id' ? t('appearance.language.indonesianHint') : t('appearance.language.englishHint'),
  }));

  return (
    <section className="space-y-3">
      <div>
        <h4 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Languages size={15} className="text-ink/60" />
          {t('appearance.language.title')}
        </h4>
        <p className="text-[11px] text-ink/60 mt-0.5">{t('appearance.language.description')}</p>
      </div>
      <div className="max-w-xs">
        <SearchSelect
          value={current}
          options={options}
          placeholder={t('appearance.language.label')}
          ariaLabel={t('appearance.language.label')}
          heading={t('appearance.language.label')}
          searchable={false}
          allowEmpty={false}
          onChange={(value) => onUpdate({ uiLocale: resolveLocale(value) })}
          className="w-full"
        />
      </div>
    </section>
  );
}
