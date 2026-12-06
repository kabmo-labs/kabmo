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

const BUTTON_SIZE = { xs: 'px-1.5 py-0.5 text-[10px]', sm: 'px-2 py-1 text-[11px]', md: 'px-2.5 py-1.5 text-xs' };
const BUTTON_TONE = {
  default: 'border-ink/15 hover:bg-ink/5 text-ink',
  primary: 'bg-ink text-canvas border-ink hover:opacity-90',
  danger: 'border-error/40 bg-error/10 font-semibold text-error hover:bg-error/15',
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
      class={`inline-flex items-center gap-1.5 rounded border transition-colors disabled:opacity-40 disabled:cursor-default ${BUTTON_SIZE[size]} ${BUTTON_TONE[variant]} ${className ?? ''}`}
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

const ICON_SIZE = { xs: 'p-0.5', sm: 'p-1', md: 'p-1.5' };
const ICON_TONE = {
  ghost: 'text-ink/50 hover:text-ink hover:bg-ink/5',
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
      class={`inline-flex flex-shrink-0 items-center justify-center rounded transition-colors disabled:cursor-default disabled:opacity-40 ${ICON_SIZE[size]} ${
        pressed ? 'bg-ink text-paper' : ICON_TONE[variant]
      } ${className ?? ''}`}
    >
      {children}
    </button>
  ),
);
