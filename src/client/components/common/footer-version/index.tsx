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
    <div className="flex shrink-0 items-center gap-2">
      <span className="hidden font-mono text-[10px] text-ink/40 @[320px]:inline">v{packageJson.version}</span>
      {updateAvailable && (
        <button
          type="button"
          onClick={onUpdateClick}
          title="Update available"
          aria-label="Update available"
          className="inline-flex items-center gap-1 rounded-full border border-ink/20 px-1 py-0.5 text-[10px] font-semibold text-ink transition-colors hover:border-ink/40 @[480px]:px-2"
        >
          <ArrowUpCircle size={12} className="@[480px]:hidden" />
          <span className="hidden @[480px]:inline">update</span>
        </button>
      )}
    </div>
  );
}
