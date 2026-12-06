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
