/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The menu and dialog kit: a trigger's list, a context menu, a confirmation
 * and a side drawer.
 *
 * A menu is a list of actions with ONE dismissal rule; every plugin that drew
 * its own `<ul role="menu">` re-implemented Escape, outside-click and the
 * danger tone. The dialog variants compose the existing `Dialog` shell.
 */

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { useEscape, useOutsideClick } from './overlay-utils';
import { useFocusTrap } from './focus-trap';
import { Button } from './buttons';
import { Dialog } from './primitives';

export interface MenuItem {
  id: string;
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

function MenuRows({ items, close }: { items: readonly MenuItem[]; close: () => void }) {
  /** Move focus among the enabled rows, as a `menu` role promises. */
  const move = (event: KeyboardEvent) => {
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const menu = (event.currentTarget as HTMLElement).parentElement;
    const rows = [...(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])];
    if (rows.length === 0) return;
    const index = rows.indexOf(event.currentTarget as HTMLButtonElement);
    const next =
      event.key === 'ArrowDown'
        ? Math.min(rows.length - 1, index + 1)
        : event.key === 'ArrowUp'
          ? Math.max(0, index - 1)
          : event.key === 'Home'
            ? 0
            : rows.length - 1;
    rows[next]?.focus();
  };

  return (
    <>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onKeyDown={move}
          onClick={() => {
            item.onSelect();
            close();
          }}
          class={`flex w-full items-center rounded px-2 py-1 text-left text-xs transition-colors disabled:cursor-default disabled:opacity-40 ${
            item.danger ? 'text-error hover:bg-error/10' : 'text-ink hover:bg-ink/5'
          }`}
        >
          {item.label}
        </button>
      ))}
    </>
  );
}

export interface DropdownMenuProps {
  label: string;
  items: readonly MenuItem[];
  trigger?: ComponentChildren;
  align?: 'start' | 'end';
}

/** A button that opens a list of actions. */
export function DropdownMenu({ label, items, trigger, align = 'start' }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useEscape(open, close);
  useOutsideClick(open, ref, close);
  // A menu opened from the keyboard lands on its first action.
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus();
  }, [open]);

  return (
    <span ref={ref} class="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        class="inline-flex items-center rounded p-1 text-ink/55 transition-colors hover:bg-ink/5 hover:text-ink"
      >
        {trigger ?? '⋯'}
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={label}
          ref={menuRef}
          class={`absolute top-full z-40 mt-1 min-w-40 rounded-md border border-ink/15 bg-paper p-1 shadow-xl ${
            align === 'end' ? 'right-0' : 'left-0'
          }`}
        >
          <MenuRows items={items} close={close} />
        </div>
      ) : null}
    </span>
  );
}

export interface ActionMenuProps {
  items: readonly MenuItem[];
  label?: string;
  align?: 'start' | 'end';
}

/** The row-level action menu: a `⋯` trigger and the same list. */
export function ActionMenu({ items, label = 'Actions', align = 'end' }: ActionMenuProps) {
  return <DropdownMenu label={label} items={items} align={align} />;
}

export interface ContextMenuProps {
  items: readonly MenuItem[];
  children: ComponentChildren;
  label?: string;
}

/** A menu at the pointer, opened by right-clicking its children. */
export function ContextMenu({ items, children, label = 'Context menu' }: ContextMenuProps) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const close = () => setAt(null);
  useEscape(at !== null, close);

  useEffect(() => {
    const doc = globalThis.document;
    if (at === null) return;
    const onPointerDown = () => close();
    document.addEventListener('pointerdown', onPointerDown);
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus();
    return () => doc.removeEventListener('pointerdown', onPointerDown);
  }, [at]);

  return (
    <span
      class="contents"
      onContextMenu={(event) => {
        event.preventDefault();
        setAt({ x: event.clientX, y: event.clientY });
      }}
    >
      {children}
      {at !== null && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="menu"
              aria-label={label}
              ref={menuRef}
              style={{ left: `${at.x}px`, top: `${at.y}px` }}
              class="fixed z-[70] min-w-40 rounded-md border border-ink/15 bg-paper p-1 shadow-xl"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <MenuRows items={items} close={close} />
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}

export interface AlertDialogProps {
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

/** A confirmation over the host's dialog shell. */
export function AlertDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  pending = false,
  onConfirm,
  onCancel,
  children,
}: AlertDialogProps) {
  if (!open) return null;
  return (
    <Dialog
      title={title}
      onClose={onCancel}
      maxWidthClass="max-w-sm"
      footer={
        <>
          <Button onClick={onCancel}>{cancelLabel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} disabled={pending} onClick={onConfirm}>
            {pending ? 'Working…' : confirmLabel}
          </Button>
        </>
      }
    >
      <div class="flex flex-col gap-2 p-4 text-xs text-ink/70">
        {message ? <p>{message}</p> : null}
        {children}
      </div>
    </Dialog>
  );
}

export interface DrawerProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ComponentChildren;
  footer?: ComponentChildren;
  side?: 'left' | 'right';
  widthClass?: string;
}

/** A side panel over the page, portalled out of any transformed ancestor. */
export function Drawer({ open, title, onClose, children, footer, side = 'right', widthClass = 'w-96' }: DrawerProps) {
  const box = useRef<HTMLElement>(null);
  useEscape(open, onClose);
  useFocusTrap(open, box);
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div class="fixed inset-0 z-[60] flex bg-ink/35" onClick={onClose}>
      <aside
        ref={box}
        tabIndex={-1}
        {...({ role: 'dialog' } as Record<string, string>)}
        aria-modal="true"
        aria-label={title}
        class={`flex h-full max-w-full flex-col border-ink/10 bg-paper text-ink shadow-2xl outline-none ${widthClass} ${
          side === 'right' ? 'ml-auto border-l' : 'mr-auto border-r'
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        <header class="flex h-10 flex-none items-center gap-2 border-b border-ink/10 px-3">
          <span class="truncate text-xs font-semibold uppercase tracking-wider text-ink">{title}</span>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            class="ml-auto rounded p-1 text-ink/40 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            ×
          </button>
        </header>
        <div class="flex-1 overflow-y-auto scrollbar-overlay-container">{children}</div>
        {footer ? <footer class="flex h-11 flex-none items-center gap-2 border-t border-ink/10 px-3">{footer}</footer> : null}
      </aside>
    </div>,
    document.body,
  );
}
