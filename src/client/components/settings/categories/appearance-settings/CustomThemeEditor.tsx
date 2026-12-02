/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The form for one user-defined palette.
 *
 * Validation lives in `shared/lib/theme/custom.ts` (the same function the
 * settings route uses), so the editor cannot save a palette the server would
 * refuse. The form is inline rather than a dialog: the palette pane is already
 * a scrolling detail view, and a modal over the settings sheet would be a
 * second focus trap inside the first.
 */

import { useState } from 'preact/hooks';
import type { ThemePalette, ThemeVariant } from '@kabmo-labs/kabmo-app-contracts/theme';
import { ThemePreview } from '@/client/components/settings/categories/appearance-settings/ThemePreview';
import {
  CUSTOM_THEME_NAME_MAX,
  CUSTOM_THEME_SLOTS,
  CUSTOM_THEME_SLOT_LABELS,
  normalizeHexColor,
  validateCustomThemeDraft,
  type CustomThemeDraft,
  type CustomThemeIssue,
  type CustomThemeSlot,
} from '@/shared/lib/theme/custom';

interface CustomThemeEditorProps {
  id?: string;
  draft: CustomThemeDraft;
  onSave: (palette: ThemePalette) => void;
  onCancel: () => void;
}

const VARIANTS: ReadonlyArray<{ id: ThemeVariant; label: string }> = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

function ColorField({
  slot,
  value,
  onChange,
}: {
  slot: CustomThemeSlot;
  value: string;
  onChange: (slot: CustomThemeSlot, value: string) => void;
}) {
  const label = CUSTOM_THEME_SLOT_LABELS[slot];
  const pickerValue = normalizeHexColor(value) ?? '#000000';
  return (
    <div className="flex items-center gap-2 rounded border border-ink/15 bg-paper px-2 py-1.5">
      <input
        type="color"
        aria-label={`${label} colour`}
        value={pickerValue}
        onInput={(event) => onChange(slot, event.currentTarget.value)}
        className="h-6 w-6 shrink-0 cursor-pointer rounded border border-ink/20 bg-transparent p-0"
      />
      <span className="min-w-[52px] shrink-0 text-[11px] font-medium text-ink/70">{label}</span>
      <input
        type="text"
        aria-label={`${label} hex`}
        value={value}
        spellcheck={false}
        onInput={(event) => onChange(slot, event.currentTarget.value)}
        className="min-w-0 flex-1 rounded border border-ink/15 bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-ink"
      />
    </div>
  );
}

export function CustomThemeEditor({ id, draft: initialDraft, onSave, onCancel }: CustomThemeEditorProps) {
  const [draft, setDraft] = useState<CustomThemeDraft>(initialDraft);
  const result = validateCustomThemeDraft(draft, id);
  const issues: CustomThemeIssue[] = result.ok ? [] : result.issues;
  // An invalid field keeps the colour the editor opened with, so the preview
  // stays a layout rather than flashing black while the user is mid-typing.
  const previewColors = Object.fromEntries(
    CUSTOM_THEME_SLOTS.map((slot) => [
      slot,
      normalizeHexColor(draft[slot]) ?? normalizeHexColor(initialDraft[slot]) ?? '#808080',
    ]),
  ) as Record<CustomThemeSlot, string>;
  const previewPalette: ThemePalette = {
    id: 'custom-preview',
    name: draft.name.trim() || 'Preview',
    family: 'custom',
    variant: draft.variant,
    ...previewColors,
  };

  const set = (key: keyof CustomThemeDraft, value: string) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
  };

  return (
    <div className="@container space-y-2.5 rounded-lg border border-ink/20 bg-paper p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="text-xs font-semibold text-ink">{id ? 'Edit custom theme' : 'New custom theme'}</h5>
        <div className="flex items-center gap-1">
          {VARIANTS.map((variant) => (
            <button
              key={variant.id}
              type="button"
              aria-pressed={draft.variant === variant.id}
              onClick={() => set('variant', variant.id)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                draft.variant === variant.id
                  ? 'border-ink bg-ink text-paper'
                  : 'border-ink/20 text-ink/70 hover:border-ink/40 hover:text-ink'
              }`}
            >
              {variant.label}
            </button>
          ))}
        </div>
      </div>

      <label className="block">
        <span className="text-[11px] font-medium text-ink/70">Name</span>
        <input
          type="text"
          value={draft.name}
          maxLength={CUSTOM_THEME_NAME_MAX}
          onInput={(event) => set('name', event.currentTarget.value)}
          className="mt-0.5 w-full rounded border border-ink/20 bg-canvas px-2 py-1 text-xs text-ink"
        />
      </label>

      <ThemePreview palette={previewPalette} />

      <div className="grid grid-cols-1 gap-1.5 @[460px]:grid-cols-2">
        {CUSTOM_THEME_SLOTS.map((slot) => (
          <ColorField
            key={slot}
            slot={slot}
            value={draft[slot]}
            onChange={(changed, value) => set(changed, value)}
          />
        ))}
      </div>

      {issues.length > 0 && (
        <div role="alert" className="space-y-0.5 rounded border border-error/30 bg-error/5 px-2 py-1.5">
          {issues.map((issue) => (
            <p key={`${issue.field}:${issue.message}`} className="text-[11px] text-error-text">
              {issue.message}
            </p>
          ))}
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded border border-ink/20 px-2.5 py-1 text-[11px] font-medium text-ink/70 hover:border-ink/40 hover:text-ink cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!result.ok}
          onClick={() => {
            if (result.ok) onSave(result.palette);
          }}
          className="rounded bg-ink px-2.5 py-1 text-[11px] font-semibold text-paper hover:bg-ink/90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          {id ? 'Save theme' : 'Create theme'}
        </button>
      </div>
    </div>
  );
}
