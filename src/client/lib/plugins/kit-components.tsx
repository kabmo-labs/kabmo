/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The host's UI primitives, handed to the kit.
 *
 * `@kabmo-labs/kabmo-ui` is published and cannot import Kabmo's source, so the
 * kit's `Dialog`, `Checkbox` and `Picker` render these adapters instead of
 * reimplementing them. One implementation of each control is the whole point:
 * a plugin dialog gets the same focus trap and Escape handling as the app's,
 * a plugin checkbox the same contrast-solved box, and a plugin picker the same
 * portalled searchable list.
 *
 * The adapters are deliberately thin — types come from the kit's contracts,
 * rendering from the host's component. Nothing here decides how a control looks.
 */

import type { CheckboxProps, DialogProps, PickerProps, ToastTone } from '@kabmo-labs/kabmo-ui';
import { Modal } from '@/client/components/common/Modal';
import { SearchSelect } from '@/client/components/common/search-select';
import { CHECKBOX_CLASS } from '@/client/components/common/checkbox/style';
import { pushToast } from '@/client/hooks/ui/toasts';

/** The host's modal shell, with the kit's title header. */
export function HostDialog({
  title,
  onClose,
  children,
  footer,
  maxWidthClass,
  form,
  ariaLabel,
}: DialogProps) {
  return (
    <Modal
      onClose={onClose}
      header={<span class="text-xs font-semibold uppercase tracking-wider text-ink">{title}</span>}
      {...(footer !== undefined ? { footer } : {})}
      {...(maxWidthClass !== undefined ? { maxWidthClass } : {})}
      ariaLabel={ariaLabel ?? title}
      {...(form
        ? {
            form: {
              onSubmit: (event: Event) => form.onSubmit(event),
              className: form.className ?? '',
            },
          }
        : {})}
    >
      {children}
    </Modal>
  );
}

/** The host's checkbox, which is a native input with the palette's own box. */
export function HostCheckbox({ checked, onChange, disabled, ariaLabel }: CheckboxProps) {
  return (
    <input
      type="checkbox"
      class={`${CHECKBOX_CLASS} size-3.5 accent-ink`}
      checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.currentTarget.checked)}
    />
  );
}

/** The host's one picker: portalled, searchable and keyboard-complete. */
export function HostPicker(props: PickerProps) {
  return <SearchSelect {...props} />;
}

/** The host's toast stack, so a plugin's message lands with the app's. */
export function hostToast(message: string, tone: ToastTone = 'error'): void {
  pushToast(message, tone);
}
