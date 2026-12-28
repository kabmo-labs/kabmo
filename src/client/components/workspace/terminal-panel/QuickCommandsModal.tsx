/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import type { FormEvent } from 'preact/compat';
import { Plus, Search } from 'lucide-preact';
import { Modal } from '@/client/components/common/Modal';
import {
  QuickCustomRow,
  QuickPresetRow,
} from '@/client/components/workspace/terminal-panel/QuickCommandRow';
import {
  TERMINAL_QUICK_PRESETS,
  quickCommandLabel,
  type QuickCommandWrite,
  type TerminalQuickCommand,
  type TerminalQuickCommandDraft,
} from '@/shared/lib/workspace/terminal/quick-commands';
import type { QuickCommandsModalMode } from '@/client/components/workspace/terminal-panel/QuickActions';

type FormState = { kind: 'closed' } | { kind: 'add' } | { kind: 'edit'; id: string };

interface TerminalQuickCommandsModalProps {
  open: boolean;
  /** `add` opens with the add form already expanded. */
  mode: QuickCommandsModalMode;
  commands: readonly TerminalQuickCommand[];
  /** The shell is not running, so Run is unavailable; editing still works. */
  disabled?: boolean;
  onRun: (command: string) => void;
  onAdd: (draft: TerminalQuickCommandDraft) => QuickCommandWrite;
  onUpdate: (id: string, draft: TerminalQuickCommandDraft) => QuickCommandWrite;
  onRemove: (id: string) => void;
  onClose: () => void;
}

const INPUT_CLASS =
  'w-full rounded-md border border-ink/15 bg-paper px-2.5 py-1.5 text-xs text-ink ' +
  'placeholder:text-ink/35 outline-none focus:border-ink/40';

const SECTION_LABEL_CLASS =
  'text-[10px] font-mono uppercase tracking-wider text-ink/50 select-none';

/**
 * The full quick-command list: built-in presets, the user's global custom
 * commands, search, and the add/edit form. Built on the shared Modal shell so
 * Escape, focus trapping and backdrop dismissal match every other dialog.
 */
export function TerminalQuickCommandsModal({
  open,
  mode,
  commands,
  disabled,
  onRun,
  onAdd,
  onUpdate,
  onRemove,
  onClose,
}: TerminalQuickCommandsModalProps) {
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<FormState>({ kind: 'closed' });
  const [label, setLabel] = useState('');
  const [command, setCommand] = useState('');
  const [error, setError] = useState<string | null>(null);

  // A closed modal keeps no filter or draft: reopening would otherwise show a
  // form over a list narrowed by a forgotten query.
  useEffect(() => {
    if (!open) {
      setQuery('');
      setForm({ kind: 'closed' });
      setLabel('');
      setCommand('');
      setError(null);
      return;
    }
    if (mode === 'add') {
      setForm({ kind: 'add' });
      setLabel('');
      setCommand('');
      setError(null);
    }
  }, [open, mode]);

  const trimmedQuery = query.trim().toLowerCase();
  const presets = useMemo(() => {
    if (!trimmedQuery) return TERMINAL_QUICK_PRESETS;
    return TERMINAL_QUICK_PRESETS.filter(
      (preset) =>
        preset.label.toLowerCase().includes(trimmedQuery) ||
        preset.command.toLowerCase().includes(trimmedQuery),
    );
  }, [trimmedQuery]);

  const custom = useMemo(() => {
    if (!trimmedQuery) return commands;
    return commands.filter(
      (entry) =>
        quickCommandLabel(entry).toLowerCase().includes(trimmedQuery) ||
        entry.command.toLowerCase().includes(trimmedQuery),
    );
  }, [commands, trimmedQuery]);

  const startAdd = () => {
    setForm({ kind: 'add' });
    setLabel('');
    setCommand('');
    setError(null);
  };

  const startEdit = (entry: TerminalQuickCommand) => {
    setForm({ kind: 'edit', id: entry.id });
    setLabel(entry.label);
    setCommand(entry.command);
    setError(null);
  };

  const closeForm = () => {
    setForm({ kind: 'closed' });
    setLabel('');
    setCommand('');
    setError(null);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const draft = { label, command };
    const result = form.kind === 'edit' ? onUpdate(form.id, draft) : onAdd(draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    closeForm();
  };

  const run = (cmd: string) => {
    onRun(cmd);
    onClose();
  };

  const handleDelete = (entry: TerminalQuickCommand) => {
    onRemove(entry.id);
    if (form.kind === 'edit' && form.id === entry.id) closeForm();
  };

  if (!open) return null;

  const noMatches = trimmedQuery.length > 0 && presets.length === 0 && custom.length === 0;

  return (
    <Modal
      onClose={onClose}
      maxWidthClass="max-w-[min(96vw,680px)]"
      ariaLabel="Quick commands"
      header={
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">Quick commands</h2>
          <p className="text-[11px] text-ink/55">
            Run in the active terminal. Custom commands are saved globally.
          </p>
        </div>
      }
    >
      <div className="p-4 space-y-4">
        <div className="relative">
          <Search
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink/40 pointer-events-none"
          />
          <input
            type="search"
            value={query}
            onInput={(event) => setQuery(event.currentTarget.value)}
            placeholder="Search label or command"
            aria-label="Search quick commands"
            className={`${INPUT_CLASS} bg-canvas pl-8 pr-3 font-mono`}
          />
        </div>

        {form.kind !== 'closed' && (
          <form
            onSubmit={handleSubmit}
            className="rounded-lg border border-ink/15 bg-canvas p-3 space-y-2.5"
          >
            <h3 className={SECTION_LABEL_CLASS}>
              {form.kind === 'edit' ? 'Edit command' : 'Add custom command'}
            </h3>
            <label className="block">
              <span className="block text-[11px] text-ink/65 mb-1">
                Label <span className="text-ink/35">(optional)</span>
              </span>
              <input
                type="text"
                value={label}
                onInput={(event) => setLabel(event.currentTarget.value)}
                placeholder="deploy"
                aria-label="Command label"
                className={INPUT_CLASS}
              />
            </label>
            <label className="block">
              <span className="block text-[11px] text-ink/65 mb-1">Command</span>
              <input
                type="text"
                value={command}
                onInput={(event) => setCommand(event.currentTarget.value)}
                placeholder="bun run build && bun run deploy"
                aria-label="Command text"
                aria-invalid={error ? 'true' : undefined}
                className={`${INPUT_CLASS} font-mono`}
              />
            </label>
            {error && (
              <p role="alert" className="text-[11px] text-error-text">
                {error}
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeForm}
                className="px-2.5 py-1 rounded text-[11px] font-medium text-ink/60 hover:text-ink transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1 rounded text-[11px] font-medium bg-ink text-canvas hover:bg-ink/90 transition-colors cursor-pointer"
              >
                {form.kind === 'edit' ? 'Save command' : 'Add command'}
              </button>
            </div>
          </form>
        )}

        {noMatches && (
          <p className="text-[11px] font-mono text-ink/50 py-2">
            No commands match &quot;{query.trim()}&quot;.
          </p>
        )}

        {presets.length > 0 && (
          <section className="space-y-1.5">
            <h3 className={SECTION_LABEL_CLASS}>Presets</h3>
            <ul className="rounded-lg border border-ink/10 divide-y divide-ink/10">
              {presets.map((preset) => (
                <QuickPresetRow
                  key={preset.command}
                  preset={preset}
                  disabled={disabled}
                  onRun={run}
                />
              ))}
            </ul>
          </section>
        )}

        {(custom.length > 0 || !trimmedQuery) && (
          <section className="space-y-1.5">
            <h3 className={SECTION_LABEL_CLASS}>Custom ({commands.length})</h3>
            {custom.length === 0 ? (
              <div className="rounded-lg border border-dashed border-ink/15 px-3 py-4 text-[11px] text-ink/55">
                No custom commands yet. Add one below and it appears in the Quick strip in every
                workspace.
              </div>
            ) : (
              <ul className="rounded-lg border border-ink/10 divide-y divide-ink/10">
                {custom.map((entry) => (
                  <QuickCustomRow
                    key={entry.id}
                    entry={entry}
                    disabled={disabled}
                    onRun={run}
                    onEdit={startEdit}
                    onDelete={handleDelete}
                  />
                ))}
              </ul>
            )}
            {form.kind === 'closed' && (
              <button
                type="button"
                onClick={startAdd}
                className="inline-flex items-center gap-1.5 rounded-md border border-ink/20 px-2.5 py-1.5 text-[11px] font-medium text-ink/80 hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors"
              >
                <Plus size={12} />
                <span>Add custom command</span>
              </button>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}
