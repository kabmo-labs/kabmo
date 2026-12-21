/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The remaining surface kit: a bottom sheet, an image lightbox, a coachmark,
 * a toast action and the notification list.
 *
 * All of them portal to `document.body`: their trigger usually lives inside a
 * panel that a transform or `contain` has made a containing block, and a
 * `position: fixed` overlay inside it would size to the panel instead of the
 * viewport.
 */

import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { useEscape } from './overlay-utils';
import { useFocusTrap } from './focus-trap';
import { Button } from './buttons';
import { Drawer } from './menus';

export interface BottomSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ComponentChildren;
  footer?: ComponentChildren;
}

/** A sheet that rises from the bottom of the viewport. */
export function BottomSheet({ open, title, onClose, children, footer }: BottomSheetProps) {
  const box = useRef<HTMLElement>(null);
  useEscape(open, onClose);
  useFocusTrap(open, box);
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div class="fixed inset-0 z-[60] flex items-end bg-ink/35" onClick={onClose}>
      <section
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        class="flex max-h-[80vh] w-full flex-col rounded-t-xl border border-ink/15 bg-paper text-ink shadow-2xl outline-none"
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
        <div class="min-h-0 flex-1 overflow-y-auto scrollbar-overlay-container">{children}</div>
        {footer ? <footer class="flex h-11 flex-none items-center gap-2 border-t border-ink/10 px-3">{footer}</footer> : null}
      </section>
    </div>,
    document.body,
  );
}

export interface LightboxProps {
  open: boolean;
  src: string;
  alt: string;
  caption?: string;
  onClose: () => void;
}

/** A full-screen image viewer. */
export function Lightbox({ open, src, alt, caption, onClose }: LightboxProps) {
  const box = useRef<HTMLDivElement>(null);
  useEscape(open, onClose);
  useFocusTrap(open, box);
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      class="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-2 bg-ink/85 p-4"
      onClick={onClose}
    >
      <img src={src} alt={alt} class="max-h-[85vh] max-w-full object-contain" onClick={(event) => event.stopPropagation()} />
      {caption ? <p class="text-[11px] text-paper/80">{caption}</p> : null}
      <button
        type="button"
        aria-label="Close"
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
        class="absolute right-3 top-3 rounded p-1 text-paper/70 transition-colors hover:bg-paper/10 hover:text-paper"
      >
        ×
      </button>
    </div>,
    document.body,
  );
}

export interface CoachmarkProps {
  open: boolean;
  title: string;
  children: ComponentChildren;
  onDismiss: () => void;
}

/** A one-off explanation anchored to the corner of the viewport. */
export function Coachmark({ open, title, children, onDismiss }: CoachmarkProps) {
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <aside
      {...({ role: 'dialog' } as Record<string, string>)}
      aria-label={title}
      class="fixed bottom-4 right-4 z-[70] flex w-72 flex-col gap-2 rounded-lg border border-ink/15 bg-paper p-3 text-ink shadow-2xl"
    >
      <p class="text-xs font-semibold">{title}</p>
      <div class="text-[11px] text-ink/65">{children}</div>
      <div class="flex justify-end">
        <Button size="xs" onClick={onDismiss}>
          Got it
        </Button>
      </div>
    </aside>,
    document.body,
  );
}

export interface ToastActionProps {
  label: string;
  onClick: () => void;
}

/** The action row inside a toast card. */
export function ToastAction({ label, onClick }: ToastActionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      class="cursor-pointer text-[11px] font-medium text-ink underline underline-offset-2 hover:text-ink/70"
    >
      {label}
    </button>
  );
}

export interface Notification {
  id: string;
  title: string;
  body?: string;
  at?: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
  onSelect?: () => void;
}

export interface NotificationCenterProps {
  open: boolean;
  onClose: () => void;
  notifications: readonly Notification[];
  emptyText?: string;
}

/** The notification list, as a right-hand drawer. */
export function NotificationCenter({ open, onClose, notifications, emptyText = 'Nothing new.' }: NotificationCenterProps) {
  const toneClass = {
    info: 'bg-info',
    success: 'bg-success',
    warning: 'bg-warning',
    error: 'bg-error',
  } as const;

  return (
    <Drawer open={open} title="Notifications" onClose={onClose} widthClass="w-80">
      {notifications.length === 0 ? (
        <p class="p-3 text-[11px] text-ink/45">{emptyText}</p>
      ) : (
        <ul class="flex flex-col">
          {notifications.map((notification) => (
            <li key={notification.id}>
              <button
                type="button"
                onClick={() => {
                  notification.onSelect?.();
                  onClose();
                }}
                class="flex w-full items-start gap-2 border-b border-ink/5 px-3 py-2 text-left hover:bg-ink/5"
              >
                <span class={`mt-1 h-1.5 w-1.5 flex-none rounded-full ${toneClass[notification.tone ?? 'info']}`} aria-hidden="true" />
                <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span class="truncate text-xs text-ink">{notification.title}</span>
                  {notification.body ? <span class="truncate text-[10px] text-ink/55">{notification.body}</span> : null}
                </span>
                {notification.at ? <span class="flex-none font-mono text-[10px] text-ink/40">{notification.at}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  );
}
