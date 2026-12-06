/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The overlay kit: things that appear NEXT TO their trigger.
 *
 * Each one keeps its own hover/focus/click state and closes on Escape. A
 * plugin no longer hand-rolls `absolute z-30` panels with a second dismissal
 * rule per call site.
 */

import type { ComponentChildren, VNode } from 'preact';
import { cloneElement, isValidElement } from 'preact';
import { useId, useRef, useState } from 'preact/hooks';
import { useEscape, useOutsideClick } from './overlay-utils';

export interface TooltipProps {
  content: string;
  children: ComponentChildren;
  side?: 'top' | 'bottom';
}

/** A short description shown on hover or keyboard focus. */
export function Tooltip({ content, children, side = 'top' }: TooltipProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  useEscape(open, () => setOpen(false));
  // The description belongs on the FOCUSABLE child, not on a wrapper a screen
  // reader never lands on. A child that is not one element keeps the wrapper
  // attribute as the fallback.
  const element = isValidElement(children) ? (children as VNode<Record<string, unknown>>) : null;
  const existing = typeof element?.props['aria-describedby'] === 'string' ? element.props['aria-describedby'] : undefined;
  const described = open ? (existing ? `${existing} ${id}` : id) : existing;
  const target = element ? cloneElement(element, { 'aria-describedby': described }) : children;

  return (
    <span
      class="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocusIn={() => setOpen(true)}
      onFocusOut={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && event.currentTarget.contains(next)) return;
        setOpen(false);
      }}
      aria-describedby={element ? undefined : described}
    >
      {target}
      {open ? (
        <span
          role="tooltip"
          id={id}
          class={`pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded border border-ink/15 bg-paper px-1.5 py-0.5 text-[10px] text-ink shadow-lg ${
            side === 'top' ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}

export interface HoverCardProps {
  content: ComponentChildren;
  children: ComponentChildren;
  widthClass?: string;
}

/** A richer hover/focus panel than a tooltip. */
export function HoverCard({ content, children, widthClass = 'w-64' }: HoverCardProps) {
  const [open, setOpen] = useState(false);
  useEscape(open, () => setOpen(false));

  return (
    <span
      class="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocusIn={() => setOpen(true)}
      onFocusOut={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && event.currentTarget.contains(next)) return;
        setOpen(false);
      }}
    >
      {children}
      {open ? (
        <div
          role="dialog"
          aria-label="Details"
          class={`absolute left-0 top-full z-40 mt-1 max-h-64 overflow-auto rounded-md border border-ink/15 bg-paper p-2 shadow-xl ${widthClass}`}
        >
          {content}
        </div>
      ) : null}
    </span>
  );
}

export interface PopoverProps {
  trigger: ComponentChildren;
  ariaLabel: string;
  children: ComponentChildren;
  align?: 'start' | 'end';
}

/** A click-to-open panel anchored to its trigger. */
export function Popover({ trigger, ariaLabel, children, align = 'start' }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const close = () => setOpen(false);
  useEscape(open, close);
  useOutsideClick(open, box, close);

  return (
    <span ref={box} class="relative inline-flex">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
        class="inline-flex items-center"
      >
        {trigger}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label={ariaLabel}
          class={`absolute top-full z-40 mt-1 min-w-48 rounded-md border border-ink/15 bg-paper p-2 shadow-xl ${
            align === 'end' ? 'right-0' : 'left-0'
          }`}
        >
          {children}
        </div>
      ) : null}
    </span>
  );
}

export type CalloutTone = 'info' | 'success' | 'warning' | 'error';

const CALLOUT_TONE: Record<CalloutTone, string> = {
  info: 'border-info/35 bg-info/10 text-info-text',
  success: 'border-success/35 bg-success/10 text-success-text',
  warning: 'border-warning/40 bg-warning/10 text-warning-text',
  error: 'border-error/40 bg-error/10 text-error-text',
};

export interface BannerProps {
  tone?: CalloutTone;
  children: ComponentChildren;
  actions?: ComponentChildren;
}

/** A full-width message band. */
export function Banner({ tone = 'info', children, actions }: BannerProps) {
  return (
    <div class={`flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-[11px] ${CALLOUT_TONE[tone]}`} role="status">
      <div class="min-w-0 flex-1">{children}</div>
      {actions ? <div class="flex flex-shrink-0 items-center gap-1">{actions}</div> : null}
    </div>
  );
}

export interface CalloutProps {
  title?: string;
  tone?: CalloutTone;
  children: ComponentChildren;
}

/** A titled message block, for an explanation beside a form or a result. */
export function Callout({ title, tone = 'info', children }: CalloutProps) {
  return (
    <div class={`flex flex-col gap-1 rounded-md border px-2.5 py-2 text-[11px] ${CALLOUT_TONE[tone]}`}>
      {title ? <p class="font-semibold">{title}</p> : null}
      <div class="text-ink/70">{children}</div>
    </div>
  );
}
