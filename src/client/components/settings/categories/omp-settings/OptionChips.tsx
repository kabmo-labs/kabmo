/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Multi-select for a row whose value is an ARRAY of schema options.
 *
 * Ordered keys (`ui.ordered`: first-match lists such as `tools.approval`) get
 * ←/→, because the ORDER is the meaning. Unordered keys (set membership such
 * as `input.continueShortcuts`) do not: omp decides by membership, so showing
 * arrows would claim a meaning the value does not have.
 *
 * Chips rather than a plain multi-select because a `<select multiple>` cannot
 * express the ordered case, and one control for both kinds keeps the two from
 * drifting. Every mutation commits immediately — there is nothing to blur — so
 * the parent's saving state is the only guard, and the add menu closes on pick.
 */

import { useState } from 'preact/hooks';
import { Plus, X } from 'lucide-preact';
import type { SchemaOption } from '@kabmo-labs/kabmo-omp/schema/schema-types';

interface OptionChipsProps {
  options: SchemaOption[];
  value: unknown;
  /** True when the order is part of the value (`ui.ordered` on the schema row). */
  ordered: boolean;
  saving: boolean;
  onCommit: (next: string[]) => void;
}

export function OptionChips({ options, value, ordered, saving, onCommit }: OptionChipsProps) {
  const [open, setOpen] = useState(false);
  const current = Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
  const remaining = options.filter((option) => !current.includes(option.value));
  // Four aria-labels and the chip text read the same option, so the lookup is
  // named once rather than repeated.
  const labelOf = (optionValue: string) => options.find((o) => o.value === optionValue)?.label || optionValue;

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= current.length) return;
    const next = [...current];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onCommit(next);
  };

  return (
    <div className="flex max-w-72 flex-wrap items-center justify-end gap-1.5">
      {current.map((chip, index) => (
        <span
          key={chip}
          className="inline-flex items-center gap-1 rounded-md border border-ink/15 bg-ink/[0.03] px-2 py-0.5 text-[10px] text-ink"
        >
          {ordered && index > 0 && (
            <button
              type="button"
              aria-label={`Move ${labelOf(chip)} earlier`}
              onClick={() => move(index, -1)}
              disabled={saving}
              className="text-ink/40 hover:text-ink cursor-pointer disabled:opacity-40"
            >
              ←
            </button>
          )}
          {labelOf(chip)}
          {ordered && index < current.length - 1 && (
            <button
              type="button"
              aria-label={`Move ${labelOf(chip)} later`}
              onClick={() => move(index, 1)}
              disabled={saving}
              className="text-ink/40 hover:text-ink cursor-pointer disabled:opacity-40"
            >
              →
            </button>
          )}
          <button
            type="button"
            aria-label={`Remove ${labelOf(chip)}`}
            onClick={() => onCommit(current.filter((entry) => entry !== chip))}
            disabled={saving}
            className="text-ink/40 hover:text-error-text cursor-pointer disabled:opacity-40"
          >
            <X size={10} />
          </button>
        </span>
      ))}

      {current.length === 0 && <span className="text-[10px] text-ink/40">nothing selected</span>}

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((isOpen) => !isOpen)}
          disabled={saving || remaining.length === 0}
          aria-expanded={open}
          aria-label="Add an option"
          className="flex items-center gap-0.5 rounded-md border border-ink/15 px-2 py-0.5 text-[10px] text-ink/70 hover:text-ink hover:bg-ink/5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Plus size={10} /> add
        </button>
        {open && remaining.length > 0 && (
          <div className="glass-popover absolute right-0 top-full z-20 mt-1 max-h-44 w-48 overflow-auto rounded-md border border-ink/15 bg-paper p-1 shadow-lg">
            {remaining.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onCommit([...current, option.value]);
                  setOpen(false);
                }}
                className="block w-full rounded px-2 py-1 text-left text-[11px] text-ink/80 hover:bg-ink/5 cursor-pointer"
              >
                {option.label || option.value}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
