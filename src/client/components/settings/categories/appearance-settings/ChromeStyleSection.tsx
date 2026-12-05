/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Settings → Appearance → Chrome.
 *
 * Two cards, each a miniature of the SAME columns drawn twice: the only thing
 * this setting decides is whether the chrome is a flat frame or a set of
 * floating cards, so the card has to show exactly that — the same bars and
 * panels, once flush and once with gutters.
 *
 * The cards are `aria-pressed` buttons rather than radios: there is no submit,
 * the choice applies on click, and `applySettingsSideEffects` writes the
 * document attribute — this file never touches the DOM itself, so the live
 * apply and the persisted value cannot disagree.
 */

import type { ComponentType } from 'preact/compat';
import type { SettingsState } from '@/shared/types';
import {
  CHROME_STYLES,
  CHROME_STYLE_COPY,
  resolveChromeStyle,
  type ChromeStyle,
} from '@/shared/lib/theme/chrome-style';

interface ChromeStyleSectionProps {
  settings: SettingsState;
  onUpdate: (updater: Partial<SettingsState> | ((previous: SettingsState) => SettingsState)) => void;
}

/** Three columns and three bars, drawn either flush or as cards. */
function Miniature({ floating }: { floating: boolean }) {
  const card = floating ? 'm-[2px] rounded-[3px] border border-ink/20 bg-paper' : '';
  return (
    <span className="flex h-full gap-[2px] rounded-md bg-canvas p-[2px]" aria-hidden="true">
      {[0, 1, 2].map((column) => (
        <span key={column} className="flex flex-1 flex-col gap-[2px]">
          <span className={`block h-[9px] bg-paper ${card}`} />
          <span className={`flex-1 bg-paper ${card}`} />
        </span>
      ))}
    </span>
  );
}

const MINIATURES: Record<ChromeStyle, ComponentType> = {
  classic: () => <Miniature floating={false} />,
  floating: () => <Miniature floating />,
};

function StyleChoices({
  selected,
  label,
  onPick,
}: {
  selected: ChromeStyle;
  label: string;
  onPick: (style: ChromeStyle) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="group" aria-label={label}>
      {CHROME_STYLES.map((style) => {
        const copy = CHROME_STYLE_COPY[style];
        const isSelected = style === selected;
        const Mini = MINIATURES[style];
        return (
          <button
            key={style}
            type="button"
            onClick={() => onPick(style)}
            aria-pressed={isSelected}
            aria-label={`${label} — ${copy.label}: ${copy.description}`}
            className={`flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
              isSelected
                ? 'border-ink/40 bg-ink/5'
                : 'border-ink/15 bg-paper hover:border-ink/30 hover:bg-ink/5'
            }`}
          >
            <span className="block h-[62px]">
              <Mini />
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-ink">{copy.label}</span>
              <span className="font-mono text-[10px] text-ink/40">{copy.caption}</span>
              {isSelected && (
                <span className="ml-auto rounded-full bg-ink px-1.5 py-[1px] text-[10px] font-semibold text-paper">
                  active
                </span>
              )}
            </span>
            <span className="text-[11px] leading-relaxed text-ink/60">{copy.description}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ChromeStyleSection({ settings, onUpdate }: ChromeStyleSectionProps) {
  return (
    <section className="space-y-3">
      <div>
        <h4 className="text-sm font-semibold text-ink">Chrome</h4>
        <p className="mt-0.5 text-[11px] text-ink/60">
          Whether the chrome is one flat frame or a set of floating cards. The two layouts are
          independent: the phone can keep floating drawers while the desktop stays flat.
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-semibold text-ink/70">Desktop chrome</p>
        <StyleChoices
          selected={resolveChromeStyle(settings.chromeStyle)}
          label="Desktop chrome style"
          onPick={(style) => onUpdate({ chromeStyle: style })}
        />
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-semibold text-ink/70">Mobile chrome</p>
        <StyleChoices
          selected={resolveChromeStyle(settings.mobileChromeStyle)}
          label="Mobile chrome style"
          onPick={(style) => onUpdate({ mobileChromeStyle: style })}
        />
      </div>
    </section>
  );
}
