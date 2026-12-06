/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The contracts for the controls the host draws.
 *
 * Split from `services.ts` so the service module stays about FUNCTIONS the host
 * provides, while these are the props of COMPONENTS it provides. A plugin
 * imports them to type its own call sites; the kit's wrappers are the only
 * consumers at runtime.
 */

import type { ComponentChildren } from 'preact';

/**
 * A titled modal, drawn by the host.
 *
 * The shell owns the scrim, focus trap, Escape, the close button and the scroll
 * boundary; a plugin supplies the title, the content and the footer. Passing the
 * host's own component through the service seam is what keeps a plugin dialog
 * looking and behaving like the app's dialogs instead of a second shell.
 */
export interface DialogProps {
  /** The dialog's name, drawn as the header. */
  title: string;
  onClose: () => void;
  children: ComponentChildren;
  /** The action row, inside the form when `form` is set. */
  footer?: ComponentChildren;
  /** Panel width class; default `max-w-md`. */
  maxWidthClass?: string;
  /** Wrap body + footer in one form. */
  form?: { onSubmit: (event: Event) => void; className?: string };
  /** Accessible name, when the title alone is not enough. */
  ariaLabel?: string;
}

/** A checkbox, drawn by the host. The visible label stays with the caller. */
export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Accessible name for the box. */
  ariaLabel: string;
}

/** One row in a picker. */
export interface PickerOption {
  value: string;
  label: string;
  hint?: string;
  group?: string;
  disabled?: boolean;
}

/** A searchable select, drawn by the host. */
export interface PickerProps {
  value: string;
  options: readonly PickerOption[];
  /** What an empty value reads as. */
  placeholder: string;
  ariaLabel: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** A short list can turn this off; a long one must keep it. */
  searchable?: boolean;
  /** Whether the empty value is a real choice. */
  allowEmpty?: boolean;
  variant?: 'field' | 'chip';
  heading?: string;
  className?: string;
  triggerLabel?: string;
}

/** A toast tone; the host owns the card and its colours. */
export type ToastTone = 'success' | 'warning' | 'error';
