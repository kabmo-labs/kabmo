/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A live miniature of the console, painted from the palette being edited.
 *
 * The swatch strip shows eight colours; this shows the RELATIONSHIPS the shell
 * derives from them: the AA text level, the solved signal words, the on-fill
 * word and the code chip's fill. It calls the same functions the real CSS
 * generator calls, so a colour that looks fine here is the colour the app will
 * paint, not a second approximation.
 *
 * `role="img"` rather than readable text: the labels inside are sample copy, and
 * a screen reader should hear "Theme preview", not a fake session.
 */

import type { ThemePalette } from '@kabmo-labs/kabmo-app-contracts/theme';
import {
  inkScale,
  onSignalTextColor,
  signalTextColor,
  type SignalSlot,
} from '@/shared/lib/theme/ink-scale';

interface ThemePreviewProps {
  palette: ThemePalette;
}

const CHIPS: ReadonlyArray<{ slot: SignalSlot; label: string }> = [
  { slot: 'success', label: 'Ready' },
  { slot: 'warning', label: 'Waiting' },
  { slot: 'error', label: 'Failed' },
  { slot: 'info', label: 'Info' },
  { slot: 'meta', label: 'Renamed' },
];

export function ThemePreview({ palette }: ThemePreviewProps) {
  const scale = inkScale(palette);
  const border = `color-mix(in srgb, ${palette.ink} 16%, ${palette.paper})`;
  const muted = scale.muted;

  return (
    <div
      role="img"
      aria-label="Theme preview"
      className="rounded-md border p-2"
      style={{ backgroundColor: palette.canvas, borderColor: border }}
    >
      <div className="flex gap-2">
        <div className="w-16 shrink-0 rounded border p-1.5" style={{ backgroundColor: palette.paper, borderColor: border }}>
          <span className="block h-1.5 w-7 rounded-full" style={{ backgroundColor: palette.ink }} />
          {[0.55, 0.42, 0.34].map((ratio) => (
            <span
              key={ratio}
              className="mt-1 block h-1 rounded-full"
              style={{ backgroundColor: `color-mix(in srgb, ${palette.ink} ${ratio * 100}%, ${palette.paper})` }}
            />
          ))}
        </div>

        <div className="min-w-0 flex-1 rounded border p-2" style={{ backgroundColor: palette.paper, borderColor: border }}>
          <span className="block text-[10px] font-semibold" style={{ color: palette.ink }}>
            Session title
          </span>
          <span className="mt-0.5 block text-[9px]" style={{ color: muted }}>
            Secondary text at the solved AA level
          </span>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {CHIPS.map((chip) => (
              <span
                key={chip.slot}
                className="rounded px-1 py-px text-[8px] font-semibold"
                style={{
                  backgroundColor: `color-mix(in srgb, ${palette[chip.slot]} 14%, ${palette.paper})`,
                  color: signalTextColor(palette, chip.slot),
                }}
              >
                {chip.label}
              </span>
            ))}
          </div>
          <div className="mt-1.5 flex gap-1">
            <span className="rounded px-1.5 py-0.5 text-[8px] font-semibold" style={{ backgroundColor: palette.ink, color: palette.paper }}>
              Send
            </span>
            <span
              className="rounded px-1.5 py-0.5 text-[8px] font-semibold"
              style={{ backgroundColor: palette.error, color: onSignalTextColor(palette, 'error') }}
            >
              Delete
            </span>
          </div>
        </div>
      </div>

      <div
        className="mt-1.5 truncate rounded px-1.5 py-1 font-mono text-[9px]"
        style={{ backgroundColor: scale.codeFill, color: palette.ink }}
      >
        inline code
      </div>
    </div>
  );
}
