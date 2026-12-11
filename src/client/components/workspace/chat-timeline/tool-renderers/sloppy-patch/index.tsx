/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Body of an omp `sloppy` `edit` (the default mode from 19.5.0): each
 * `@@:find` anchor and the rows that replace or follow it. omp only reports
 * the applied diff on the toolResult (`details.diff`/`details.patch`), so this
 * view is what the Edit panel shows while the call streams and whenever a
 * result carries no diff at all.
 */

import type { SloppyAction, SloppySection } from '@kabmo-labs/kabmo-omp/session-core/sloppy-patch';

/** The action header in the model's own words, so the card reads like the payload. */
const ACTION_LABEL: Record<SloppyAction, string> = {
  rep: '@@:rep',
  repn: '@@:repn · all matches',
  before: '@@:before',
  after: '@@:after',
};

function Row({ sign, row }: { sign: '-' | '+'; row: string }) {
  const removed = sign === '-';
  return (
    <div
      className={`flex gap-2 whitespace-pre px-2.5 font-mono text-[11px] leading-relaxed ${
        removed ? 'bg-error/[0.05] text-error-text' : 'bg-success/[0.05] text-success-text'
      }`}
    >
      <span className="shrink-0 select-none opacity-60">{sign}</span>
      <span className="min-w-0 break-words">{row}</span>
    </div>
  );
}

export function SloppyPatch({ sections }: { sections: SloppySection[] }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">Sloppy Patch</div>
      <div className="overflow-hidden rounded-lg border border-ink/8">
        {sections.map((section, sectionIndex) => (
          <div key={`${section.path ?? 'file'}-${sectionIndex}`} className="border-b border-ink/6 last:border-b-0">
            <div className="flex min-w-0 items-center gap-2 bg-canvas/40 px-2.5 py-1.5">
              <span className="truncate font-mono text-[10.5px] font-medium text-ink">
                {section.path ?? 'File'}
              </span>
            </div>
            {section.hunks.map((hunk, hunkIndex) => (
              <div key={hunkIndex} className="border-t border-ink/6 first:border-t-0">
                <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-ink/45">@@:find</div>
                {hunk.find.map((row, rowIndex) => (
                  <Row key={`find-${rowIndex}`} sign="-" row={row} />
                ))}
                {hunk.action && (
                  <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-ink/45">
                    {ACTION_LABEL[hunk.action]}
                  </div>
                )}
                {hunk.body.map((row, rowIndex) => (
                  <Row key={`body-${rowIndex}`} sign="+" row={row} />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
