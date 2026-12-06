/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The command and confirmation kit.
 *
 * A confirmation is one dangerous sentence; a command palette is one filtered
 * list. Both compose the existing dialog, button and overlay primitives instead
 * of re-implementing their dismissal rules.
 */

import type { ComponentChildren } from 'preact';
import { useId, useMemo, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { useEscape, useOutsideClick } from './overlay-utils';
import { useFocusTrap } from './focus-trap';
import { Button } from './buttons';
import { AlertDialog } from './menus';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ComponentChildren;
}

/** A confirmation whose default is the destructive answer's opposite. */
export function ConfirmDialog({
  danger = true,
  confirmLabel = 'Confirm',
  ...props
}: ConfirmDialogProps) {
  return <AlertDialog {...props} danger={danger} confirmLabel={confirmLabel} />;
}

/** The trailing row of a hand-built dialog. */
export function DialogActions({ children }: { children: ComponentChildren }) {
  return <div class="flex items-center justify-end gap-2 border-t border-ink/10 px-4 py-3">{children}</div>;
}

export interface PopconfirmProps {
  label: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  children: ComponentChildren;
}

/** A small confirmation anchored to the control it acts on. */
export function Popconfirm({
  label,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = true,
  onConfirm,
  children,
}: PopconfirmProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const close = () => setOpen(false);
  useEscape(open, close);
  useOutsideClick(open, ref, close);

  return (
    <span ref={ref} class="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        class="inline-flex items-center"
      >
        {children}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label={label}
          class="absolute right-0 top-full z-40 mt-1 flex w-56 flex-col gap-2 rounded-md border border-ink/15 bg-paper p-2 shadow-xl"
        >
          <p class="text-[11px] text-ink/70">{message}</p>
          <div class="flex items-center justify-end gap-1">
            <Button size="xs" onClick={close}>
              {cancelLabel}
            </Button>
            <Button
              size="xs"
              variant={danger ? 'danger' : 'primary'}
              onClick={() => {
                close();
                onConfirm();
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </div>
      ) : null}
    </span>
  );
}

export interface Command {
  id: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  onSelect: () => void;
}

export interface CommandMenuProps {
  commands: readonly Command[];
  placeholder?: string;
  emptyText?: string;
  autoFocus?: boolean;
  onSelect?: (command: Command) => void;
}

/** The filtered list a palette and a command sheet share. */
export function CommandMenu({
  commands,
  placeholder = 'Type a command…',
  emptyText = 'No matching command',
  autoFocus = false,
  onSelect,
}: CommandMenuProps) {
  const [query, setQuery] = useState('');
  const inputId = useId();
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return commands;
    return commands.filter((command) => `${command.label} ${command.hint ?? ''}`.toLowerCase().includes(needle));
  }, [commands, query]);
  const run = (command: Command) => {
    onSelect?.(command);
    command.onSelect();
  };

  return (
    <div class="flex flex-col">
      <input
        id={inputId}
        type="search"
        value={query}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label="Search commands"
        onInput={(event) => setQuery(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          const first = shown.find((command) => !command.disabled);
          if (!first) return;
          event.preventDefault();
          run(first);
        }}
        class="w-full border-b border-ink/10 bg-transparent px-3 py-2.5 text-xs text-ink placeholder-ink/35 focus:outline-none"
      />
      <ul role="listbox" aria-label="Commands" class="max-h-80 overflow-auto py-1">
        {shown.length === 0 ? <li class="px-3 py-2 text-[11px] text-ink/45">{emptyText}</li> : null}
        {shown.map((command) => (
          <li key={command.id}>
            <button
              type="button"
              role="option"
              aria-selected={false}
              disabled={command.disabled}
              onClick={() => run(command)}
              class="flex w-full flex-col gap-0.5 px-3 py-1.5 text-left text-xs text-ink hover:bg-ink/5 disabled:cursor-default disabled:opacity-40"
            >
              {command.label}
              {command.hint ? <span class="text-[10px] text-ink/45">{command.hint}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  commands: readonly Command[];
  placeholder?: string;
  emptyText?: string;
}

/** A modal command list over the page. */
export function CommandPalette({ open, onClose, commands, placeholder, emptyText }: CommandPaletteProps) {
  const box = useRef<HTMLDivElement>(null);
  useEscape(open, onClose);
  useFocusTrap(open, box);
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div class="fixed inset-0 z-[70] flex items-start justify-center bg-ink/35 p-4 pt-[15vh]" onClick={onClose}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        class="w-full max-w-lg overflow-hidden rounded-xl border border-ink/15 bg-paper text-ink shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <CommandMenu
          commands={commands}
          autoFocus
          placeholder={placeholder}
          emptyText={emptyText}
          onSelect={onClose}
        />
      </div>
    </div>,
    document.body,
  );
}
