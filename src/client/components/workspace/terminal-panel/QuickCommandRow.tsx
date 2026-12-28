/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useState } from 'preact/hooks';
import { Pencil, Play, Trash2 } from 'lucide-preact';
import {
  quickCommandLabel,
  type TerminalQuickCommand,
  type TerminalQuickPreset,
} from '@/shared/lib/workspace/terminal/quick-commands';

const RUN_CLASS =
  'inline-flex items-center gap-1 rounded border border-ink/15 bg-canvas px-2 py-1 text-[11px] ' +
  'font-mono text-ink/80 hover:text-ink hover:bg-ink/5 disabled:opacity-40 disabled:cursor-default ' +
  'cursor-pointer transition-colors';

const ICON_BUTTON_CLASS =
  'inline-flex items-center justify-center rounded p-1 text-ink/50 hover:text-ink hover:bg-ink/5 ' +
  'cursor-pointer transition-colors';

interface QuickPresetRowProps {
  preset: TerminalQuickPreset;
  disabled?: boolean;
  onRun: (command: string) => void;
}

/** A built-in preset: read-only, only Run is offered. */
export function QuickPresetRow({ preset, disabled, onRun }: QuickPresetRowProps) {
  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium text-ink truncate">{preset.label}</div>
        <div className="text-[11px] font-mono text-ink/50 truncate">{preset.command}</div>
      </div>
      <button
        type="button"
        onClick={() => onRun(preset.command)}
        disabled={disabled}
        aria-label={`Run ${preset.label}`}
        className={RUN_CLASS}
      >
        <Play size={11} />
        <span>Run</span>
      </button>
    </li>
  );
}

interface QuickCustomRowProps {
  entry: TerminalQuickCommand;
  disabled?: boolean;
  onRun: (command: string) => void;
  onEdit: (entry: TerminalQuickCommand) => void;
  onDelete: (entry: TerminalQuickCommand) => void;
}

/** A user command: Run, Edit and a two-step Delete so a tap cannot wipe it. */
export function QuickCustomRow({ entry, disabled, onRun, onEdit, onDelete }: QuickCustomRowProps) {
  const [confirming, setConfirming] = useState(false);
  const entryLabel = quickCommandLabel(entry);

  return (
    <li className="px-3 py-2 space-y-1.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-ink break-words">{entryLabel}</div>
          <div className="text-[11px] font-mono text-ink/55 break-all">{entry.command}</div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => onRun(entry.command)}
            disabled={disabled}
            aria-label={`Run ${entryLabel}`}
            className={RUN_CLASS}
          >
            <Play size={11} />
            <span>Run</span>
          </button>
          <button
            type="button"
            onClick={() => onEdit(entry)}
            aria-label={`Edit ${entryLabel}`}
            title="Edit"
            className={ICON_BUTTON_CLASS}
          >
            <Pencil size={12} />
          </button>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Delete ${entryLabel}`}
            title="Delete"
            className={ICON_BUTTON_CLASS}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
      {confirming && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-error/30 bg-error/5 px-2.5 py-1.5">
          <span className="text-[11px] text-ink/70">Delete this command?</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="px-2 py-0.5 rounded text-[11px] text-ink/60 hover:text-ink transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onDelete(entry)}
              className="px-2 py-0.5 rounded border border-error/40 text-[11px] font-medium text-error-text hover:bg-error/10 transition-colors cursor-pointer"
            >
              Delete
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
