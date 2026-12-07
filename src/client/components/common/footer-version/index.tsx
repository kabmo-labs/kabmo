/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The footer's version stamp and update offer.
 *
 * The offer is a word where the footer has room and a glyph where it does not;
 * both forms keep the same accessible name, so the control never becomes an
 * unnamed icon.
 */

import { ArrowUpCircle } from 'lucide-preact';
import packageJson from '@/../package.json';

interface FooterVersionInfoProps {
  updateAvailable?: boolean;
  onUpdateClick?: () => void;
}

export function FooterVersionInfo({ updateAvailable, onUpdateClick }: FooterVersionInfoProps) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {/* The stamp rides the footer's own text line: a 12px strut with the
          10px glyphs on ITS baseline. Centred on its own 10px line box, the
          digits sat a pixel above the 12px labels (and the icon boxes) beside
          them, so `About v0.63.0` read as two different lines. */}
      <span className="text-xs leading-4 text-ink/40">
        <span className="font-mono text-[10px] leading-none">v{packageJson.version}</span>
      </span>
      {updateAvailable && (
        <button
          type="button"
          onClick={onUpdateClick}
          title="Update available"
          aria-label="Update available"
          className="inline-flex items-center gap-1 rounded-full border border-ink/20 px-1 py-0.5 text-[10px] font-semibold text-ink transition-colors hover:border-ink/40 @[480px]/footer:px-2"
        >
          <ArrowUpCircle size={12} className="@[480px]/footer:hidden" />
          <span className="hidden @[480px]/footer:inline">update</span>
        </button>
      )}
    </div>
  );
}
