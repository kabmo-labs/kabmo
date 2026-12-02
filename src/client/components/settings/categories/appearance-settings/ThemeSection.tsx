/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Settings → Appearance → Palette.
 *
 * The app palette: the built-in grid plus the user's saved palettes, with the
 * custom editor below it. It exists as a
 * section rather than inline markup because every other group's sections are
 * components with a heading, and a first group that was the odd one out would
 * be the file that has to change when the next section is added.
 */

import type { SettingsState } from '@/shared/types';
import { THEMES, resolveThemeId } from '@/shared/lib/theme/catalog';
import { ThemeGrid } from '@/client/components/settings/categories/appearance-settings/ThemeGrid';
import { CustomThemeSection } from '@/client/components/settings/categories/appearance-settings/CustomThemeSection';

interface ThemeSectionProps {
  settings: SettingsState;
  onUpdate: (updater: Partial<SettingsState> | ((prev: SettingsState) => SettingsState)) => void;
}

export function ThemeSection({ settings, onUpdate }: ThemeSectionProps) {
  return (
    <section className="space-y-3">
      <div>
        <h4 className="text-sm font-semibold text-ink">Console palette</h4>
        <p className="mt-0.5 text-[11px] text-ink/60">
          The colours every surface, row and dialog is painted from. The code editor has its own theme,
          in the Editor group.
        </p>
      </div>

      <ThemeGrid
        themes={[...settings.customThemes, ...THEMES]}
        selectedId={settings.theme}
        onSelect={(theme) => onUpdate({ theme: resolveThemeId(theme) })}
      />

      <CustomThemeSection settings={settings} onUpdate={onUpdate} />
    </section>
  );
}
