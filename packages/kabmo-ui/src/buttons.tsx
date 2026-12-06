/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The action kit: a text button and an icon-only button.
 *
 * Both carry the padding, border, tone and disabled state, so a plugin never
 * writes a one-off `px-2 py-1 rounded border` again. Split from
 * `components.tsx` because the dialogs and menus compose them.
 *
 * The frame is the HOST's frame: `rounded-lg` with `px-3 py-1.5` for a text
 * button, `rounded-md` with `p-1.5` for an icon, and the ghost icon tone at
 * `text-ink/80` — the same numbers `common/header-button` and the settings
 * action rows draw. The kit used to sit a step smaller and squarer (`rounded`,
 * `p-1`, `text-ink/50`), which made a plugin panel's toolbar read as a
 * different product beside the built-in views it sits next to.
 */

import type { ComponentChildren } from 'preact';
import { forwardRef } from 'preact/compat';

interface ButtonProps {
  children: ComponentChildren;
  onClick?: () => void;
  disabled?: boolean;
  /** A tooltip and accessible description for an abbreviated label. */
  title?: string;
  /** An explicit accessible name when the visible label is abbreviated. */
  ariaLabel?: string;
  type?: 'button' | 'submit';
  /** `primary` is the one action; `danger` is destructive. */
  variant?: 'default' | 'primary' | 'danger';
  size?: 'xs' | 'sm' | 'md';
  /** Layout only — padding, border and tone stay the kit's. */
  className?: string;
}

const BUTTON_SIZE = { xs: 'px-1.5 py-0.5 text-[10px]', sm: 'px-2 py-1 text-[11px]', md: 'px-3 py-1.5 text-xs' };
const BUTTON_TONE = {
  default: 'border-ink/20 text-ink/70 hover:bg-ink/5 hover:text-ink hover:border-ink/40',
  primary: 'bg-ink text-canvas border-ink hover:bg-ink/90',
  danger: 'border-error text-error-text hover:bg-error/5',
};

/** A button. One padding, border and tone per role, in every plugin. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ children, onClick, disabled, title, ariaLabel, type = 'button', variant = 'default', size = 'md', className }, ref) => (
    <button
      ref={ref}
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      class={`inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors disabled:opacity-40 disabled:cursor-default ${BUTTON_SIZE[size]} ${BUTTON_TONE[variant]} ${className ?? ''}`}
    >
      {children}
    </button>
  ),
);

interface IconButtonProps {
  children: ComponentChildren;
  /** The control's only name; required, because the glyph is not one. */
  ariaLabel: string;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  type?: 'button' | 'submit';
  variant?: 'ghost' | 'outline' | 'danger' | 'success' | 'warning';
  size?: 'xs' | 'sm' | 'md';
  /** Layout/visibility only; the tone and padding stay the kit's. */
  className?: string;
  /** A toggle's state; renders `aria-pressed` and the filled tone. */
  pressed?: boolean;
  /** Disclosure state, for a button that opens a panel below it. */
  ariaExpanded?: boolean;
  ariaControls?: string;
}

const ICON_SIZE = { xs: 'p-1', sm: 'p-1.5', md: 'p-2' };
const ICON_TONE = {
  ghost: 'text-ink/80 hover:bg-ink/5',
  outline: 'border border-ink/15 text-ink/70 hover:bg-ink/5 hover:text-ink',
  danger: 'text-error hover:bg-error/10',
  success: 'text-success-text hover:bg-success/10',
  warning: 'text-warning-text hover:bg-warning/10',
};

/**
 * A header action: the host's `common/header-button` in the kit.
 *
 * Same box as `IconButton` (the two must sit on one 40px chrome row), but the
 * header's own semantics: the accessible name IS the tooltip, `busy` is
 * announced while a read is in flight, and a pressed toggle holds the hover
 * tint rather than inverting to a solid fill. Built-in right-panel views draw
 * this control through `HeaderButton`; a plugin header that used `IconButton`
 * read as a slightly different button beside them.
 */
interface HeaderButtonProps {
  /** The accessible name, also the tooltip when `title` is absent. */
  label: string;
  /** A longer tooltip for a control whose name is abbreviated. */
  title?: string;
  onClick: () => void;
  disabled?: boolean;
  /** Marks the control busy for assistive tech while its read is in flight. */
  busy?: boolean;
  /** A toggle's ON state; leaves `aria-pressed` off when undefined. */
  pressed?: boolean;
  /** Disclosure state, for a button that opens a sheet or a row below it. */
  ariaExpanded?: boolean;
  /** The element the disclosure controls. */
  ariaControls?: string;
  /** Layout only — the frame stays the kit's. */
  className?: string;
  children: ComponentChildren;
}

export const HeaderButton = forwardRef<HTMLButtonElement, HeaderButtonProps>(
  ({ label, title, onClick, disabled, busy, pressed, ariaExpanded, ariaControls, className, children }, ref) => (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
      aria-busy={busy || undefined}
      aria-pressed={pressed === undefined ? undefined : pressed}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      class={`flex-shrink-0 rounded-md p-1.5 transition-colors disabled:opacity-50 ${
        pressed ? 'bg-ink/10 text-ink' : 'text-ink/80 hover:bg-ink/5'
      } ${className ?? ''}`}
    >
      {children}
    </button>
  ),
);

interface RefreshButtonProps {
  /** The accessible name; `Refresh` when the view has no more specific name. */
  label?: string;
  /** A longer tooltip, when the name is abbreviated. */
  title?: string;
  onClick: () => void;
  /** Spins the glyph and announces the read in flight. */
  busy?: boolean;
  disabled?: boolean;
  /** Layout only — the frame stays the kit's. */
  className?: string;
}

/**
 * The header's refresh control.
 *
 * `HeaderButton` plus the shared `RefreshCw` geometry — the SAME four subpaths
 * and the SAME `lucide lucide-refresh-cw` class the host's own `RefreshButton`
 * draws. The class is load-bearing: the colour icon mode paints a glyph by its
 * `lucide-<name>` key, so a hand-drawn refresh arrow without it stays monochrome
 * beside a built-in panel's tinted one.
 */
export const RefreshButton = forwardRef<HTMLButtonElement, RefreshButtonProps>(
  ({ label = 'Refresh', title, onClick, busy = false, disabled, className }, ref) => (
    <HeaderButton
      ref={ref}
      label={label}
      {...(title ? { title } : {})}
      onClick={onClick}
      busy={busy}
      disabled={disabled}
      className={className}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        class={`lucide lucide-refresh-cw${busy ? ' animate-spin' : ''}`}
        aria-hidden="true"
      >
        <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
        <path d="M21 3v5h-5" />
        <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
        <path d="M8 16H3v5" />
      </svg>
    </HeaderButton>
  ),
);

/** An icon-only action. The glyph stays the caller's; the frame is the kit's. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ children, ariaLabel, onClick, disabled, title, type = 'button', variant = 'ghost', size = 'sm', className, pressed, ariaExpanded, ariaControls }, ref) => (
    <button
      ref={ref}
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title ?? ariaLabel}
      aria-label={ariaLabel}
      aria-pressed={pressed}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      class={`inline-flex flex-shrink-0 items-center justify-center rounded-md transition-colors disabled:cursor-default disabled:opacity-40 ${ICON_SIZE[size]} ${
        pressed ? 'bg-ink text-paper' : ICON_TONE[variant]
      } ${className ?? ''}`}
    >
      {children}
    </button>
  ),
);
