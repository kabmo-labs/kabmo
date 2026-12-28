/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { Plus, Settings2, Zap } from 'lucide-preact';
import {
  MAX_VISIBLE_TERMINAL_QUICK_COMMANDS,
  TERMINAL_QUICK_PRESETS,
  quickCommandLabel,
  type TerminalQuickCommand,
} from '@/shared/lib/workspace/terminal/quick-commands';

export type QuickCommandsModalMode = 'list' | 'add';

interface TerminalQuickActionsProps {
  /** User-defined global commands, rendered after the built-in presets. */
  commands: readonly TerminalQuickCommand[];
  onSelectCommand: (cmd: string) => void;
  onManage: (mode: QuickCommandsModalMode) => void;
  disabled?: boolean;
}

const CHIP_CLASS =
  'px-2 py-0.5 rounded text-[10px] font-mono bg-canvas hover:bg-ink/5 active:bg-ink/10 ' +
  'text-ink/80 hover:text-ink border border-ink/15 transition-all whitespace-nowrap ' +
  'disabled:opacity-40 cursor-pointer shadow-2xs';

const MANAGE_CLASS =
  'inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-paper ' +
  'hover:bg-ink/5 active:bg-ink/10 text-ink/60 hover:text-ink border border-dashed border-ink/20 ' +
  'transition-all whitespace-nowrap cursor-pointer';

/**
 * The quick command strip above the terminal canvas.
 *
 * Presets are code; custom commands come from the global settings blob. The
 * strip draws at most `MAX_VISIBLE_TERMINAL_QUICK_COMMANDS` custom chips so a
 * long list cannot push the terminal canvas off screen; the overflow chip opens
 * the modal, where the full list, search and editing live.
 */
export function TerminalQuickActions({
  commands,
  onSelectCommand,
  onManage,
  disabled,
}: TerminalQuickActionsProps) {
  const visibleCustom = commands.slice(0, MAX_VISIBLE_TERMINAL_QUICK_COMMANDS);
  const hiddenCount = commands.length - visibleCustom.length;

  return (
    <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 bg-paper border-b border-ink/10 flex-shrink-0">
      <div className="flex items-center space-x-1 text-[10px] font-mono text-ink/50 uppercase tracking-wider flex-shrink-0 select-none">
        <Zap size={11} className="text-warning-text" />
        <span>Quick:</span>
      </div>
      {TERMINAL_QUICK_PRESETS.map((item) => (
        <button
          key={item.command}
          type="button"
          disabled={disabled}
          onClick={() => onSelectCommand(item.command)}
          title={item.command}
          className={CHIP_CLASS}
        >
          {item.label}
        </button>
      ))}
      {visibleCustom.map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={disabled}
          onClick={() => onSelectCommand(item.command)}
          title={item.command}
          className={`${CHIP_CLASS} max-w-40 truncate`}
        >
          {quickCommandLabel(item)}
        </button>
      ))}
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => onManage('list')}
          title="Show all custom commands"
          className={MANAGE_CLASS}
        >
          +{hiddenCount} more
        </button>
      )}
      <span className="w-px h-4 bg-ink/15 flex-shrink-0" aria-hidden />
      <button
        type="button"
        onClick={() => onManage('add')}
        title="Add a custom command"
        className={MANAGE_CLASS}
      >
        <Plus size={11} />
        <span>Add</span>
      </button>
      <button
        type="button"
        onClick={() => onManage('list')}
        title="Manage quick commands"
        className={MANAGE_CLASS}
      >
        <Settings2 size={11} />
        <span>Manage{commands.length > 0 ? ` (${commands.length})` : ''}</span>
      </button>
    </div>
  );
}
