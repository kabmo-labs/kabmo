/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Settings → Appearance → Palette → Custom themes.
 *
 * The built-in grid is a catalog; this is the user's own shelf. A saved palette
 * lives in the same settings blob as `theme`, so the next page load paints it in
 * the first frame rather than after a round trip. Create, edit and delete all
 * go through one `onUpdate`, which registers the table and rewrites the active
 * palette in the same edit.
 */

import { useState } from 'preact/hooks';
import { Pencil, Plus, Trash2 } from 'lucide-preact';
import type { ThemePalette } from '@kabmo-labs/kabmo-app-contracts/theme';
import type { SettingsState } from '@/shared/types';
import { DEFAULT_THEME_ID, resolveTheme, type ThemeId } from '@/shared/lib/theme/catalog';
import {
  CUSTOM_THEME_SLOTS,
  MAX_CUSTOM_THEMES,
  draftFromCustomTheme,
  emptyCustomThemeDraft,
  type CustomThemeDraft,
} from '@/shared/lib/theme/custom';
import { CustomThemeEditor } from '@/client/components/settings/categories/appearance-settings/CustomThemeEditor';

interface CustomThemeSectionProps {
  settings: SettingsState;
  onUpdate: (updater: Partial<SettingsState> | ((prev: SettingsState) => SettingsState)) => void;
}

interface Editing {
  id?: string;
  draft: CustomThemeDraft;
}

export function CustomThemeSection({ settings, onUpdate }: CustomThemeSectionProps) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const themes = settings.customThemes;
  const atLimit = themes.length >= MAX_CUSTOM_THEMES;

  const save = (palette: ThemePalette) => {
    const next = editing?.id
      ? themes.map((theme) => (theme.id === palette.id ? palette : theme))
      : [...themes, palette];
    // Editing an inactive palette must not steal the selection; creating one
    // does select it, because the user just made it to use it.
    const activeId: ThemeId = editing?.id && editing.id !== settings.theme ? settings.theme : (palette.id as ThemeId);
    onUpdate({ customThemes: next, theme: activeId });
    setEditing(null);
  };

  const remove = (id: string) => {
    onUpdate({
      customThemes: themes.filter((theme) => theme.id !== id),
      theme: settings.theme === id ? DEFAULT_THEME_ID : settings.theme,
    });
    setConfirmingId(null);
    if (editing?.id === id) setEditing(null);
  };

  return (
    <section className="space-y-2 rounded-lg border border-ink/15 bg-canvas/40 p-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h5 className="text-sm font-semibold text-ink">Custom themes</h5>
          <p className="mt-0.5 text-[11px] text-ink/60">
            Save your own palette. Each one is stored with your settings and paints the first frame on
            every device that opens this install.
          </p>
        </div>
        <button
          type="button"
          disabled={atLimit || editing !== null}
          onClick={() =>
            setEditing({ draft: emptyCustomThemeDraft(resolveTheme(settings.theme).variant) })
          }
          className="flex shrink-0 items-center gap-1 rounded border border-ink/20 px-2.5 py-1 text-[11px] font-medium text-ink/70 hover:border-ink/40 hover:text-ink disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Plus size={12} />
          New theme
        </button>
      </div>

      {atLimit && (
        <p className="text-[11px] text-warning-text">
          The limit is {MAX_CUSTOM_THEMES} custom themes. Delete one to make room.
        </p>
      )}

      {themes.length === 0 ? (
        <p className="rounded border border-dashed border-ink/20 px-2.5 py-2 text-[11px] text-ink/60">
          No custom themes yet. Create one to keep a palette of your own.
        </p>
      ) : (
        <ul className="space-y-1">
          {themes.map((theme) => {
            const active = theme.id === settings.theme;
            return (
              <li
                key={theme.id}
                className="flex flex-wrap items-center gap-2 rounded border border-ink/15 bg-paper px-2 py-1.5"
              >
                <div className="flex shrink-0 items-center gap-0.5" aria-hidden="true">
                  {CUSTOM_THEME_SLOTS.map((slot) => (
                    <span
                      key={slot}
                      title={`${slot}: ${theme[slot]}`}
                      style={{ backgroundColor: theme[slot] }}
                      className="h-4 w-3 rounded-[2px] border border-ink/10"
                    />
                  ))}
                </div>
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-ink" title={theme.name}>
                  {theme.name}
                </span>
                <span className="shrink-0 rounded-full border border-ink/15 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wider text-ink/50">
                  {theme.variant}
                </span>
                {active && <span className="shrink-0 text-[10px] font-semibold text-ink">Active</span>}

                {confirmingId === theme.id ? (
                  <span className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => remove(theme.id)}
                      className="rounded bg-error px-2 py-1 text-[10px] font-semibold text-error-on cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingId(null)}
                      className="rounded border border-ink/20 px-2 py-1 text-[10px] font-medium text-ink/70 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <span className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={`Edit ${theme.name}`}
                      onClick={() => setEditing({ id: theme.id, draft: draftFromCustomTheme(theme) })}
                      className="rounded p-1 text-ink/60 hover:bg-ink/5 hover:text-ink cursor-pointer"
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${theme.name}`}
                      onClick={() => setConfirmingId(theme.id)}
                      className="rounded p-1 text-ink/60 hover:bg-error/10 hover:text-error-text cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <CustomThemeEditor
          key={editing.id ?? 'new'}
          id={editing.id}
          draft={editing.draft}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      )}
    </section>
  );
}
