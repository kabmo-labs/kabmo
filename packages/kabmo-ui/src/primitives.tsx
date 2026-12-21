/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The primitives a plugin cannot draw the same way twice.
 *
 * A dialog, a checkbox and a picker each have behaviour the app already owns —
 * focus and Escape, the platform's checkbox rendering, a portalled searchable
 * list. Reimplementing them per plugin is how one panel's dialog scrolls
 * differently or its picker is a native `<select>`. These wrappers render the
 * HOST's components through the service seam; the fallbacks exist only for a
 * plugin's own test harness, where no host is running.
 */

import { useEffect, useRef } from 'preact/hooks';
import { useFocusTrap } from './focus-trap';
import { uiKitServices } from './services';
import type { CheckboxProps, DialogProps, PickerProps, ToastTone } from './controls';

/**
 * A titled modal, drawn by the host's own shell.
 *
 * The scrim, focus trap, Escape and close button are the app's; a plugin passes
 * the content. Without a host component (a plugin's own test harness) the
 * fallback below keeps the dialog usable rather than rendering nothing.
 */
export function Dialog(props: DialogProps) {
  const Host = uiKitServices()?.dialog?.() ?? null;
  if (!Host) return <DialogFallback {...props} />;
  return <Host {...props} />;
}

function DialogFallback({
  title,
  onClose,
  children,
  footer,
  maxWidthClass = 'max-w-md',
  form,
  ariaLabel,
}: DialogProps) {
  // The host's shell owns Escape, focus and scroll; this fallback is only
  // reached in a plugin's own test harness, so it carries the same contract.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const win = globalThis.window;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => win.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  useFocusTrap(true, box);

  const body = (
    <>
      {children}
      {footer}
    </>
  );
  return (
    <div class="fixed inset-0 z-[60] flex items-center justify-center bg-ink/40 p-4" onClick={onClose}>
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
        class={`bg-paper border border-ink/15 rounded-xl shadow-2xl w-full ${maxWidthClass} max-h-full flex flex-col overflow-hidden text-ink outline-none`}
        onClick={(event) => event.stopPropagation()}
      >
        <div class="px-5 py-4 border-b border-ink/10 flex items-center justify-between flex-shrink-0">
          <span class="text-xs font-semibold uppercase tracking-wider text-ink">{title}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            class="p-1 rounded text-ink/40 hover:text-ink hover:bg-ink/5 transition-colors cursor-pointer"
          >
            ×
          </button>
        </div>
        {form ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              form.onSubmit(event);
            }}
            class={`${form.className ?? ''} min-h-0 overflow-y-auto`}
          >
            {body}
          </form>
        ) : (
          <div class="min-h-0 overflow-y-auto">{body}</div>
        )}
      </div>
    </div>
  );
}

/**
 * A checkbox, drawn by the host.
 *
 * The visible label belongs to the caller; the control carries the accessible
 * name. The fallback is the same native input with the host's own class, so a
 * plugin's test harness still renders a real checkbox.
 */
export function Checkbox(props: CheckboxProps) {
  const Host = uiKitServices()?.checkbox?.() ?? null;
  if (Host) return <Host {...props} />;
  return (
    <input
      type="checkbox"
      class="kabmo-checkbox size-3.5 accent-ink"
      checked={props.checked}
      disabled={props.disabled}
      aria-label={props.ariaLabel}
      onChange={(event) => props.onChange(event.currentTarget.checked)}
    />
  );
}

/**
 * A searchable select, drawn by the host.
 *
 * A native `<select>` is the fallback ONLY outside the app (a plugin's own test
 * harness), where no host control exists; in Kabmo every picker is the host's
 * portalled, searchable one.
 */
export function Picker(props: PickerProps) {
  const Host = uiKitServices()?.picker?.() ?? null;
  if (Host) return <Host {...props} />;

  const {
    value,
    options,
    placeholder,
    ariaLabel,
    onChange,
    disabled,
    allowEmpty = true,
    className,
  } = props;

  // Degraded path: only a plugin's own test harness has no host control.
  return (
    <select
      class={className ?? 'rounded-md border border-ink/15 bg-paper px-2 py-1 text-xs text-ink'}
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.currentTarget.value)}
    >
      {allowEmpty ? <option value="">{placeholder}</option> : null}
      {options.map((option) => (
        <option key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/**
 * A toast in the host's notification stack.
 *
 * The host decides the card, its tone colours and where it stacks; a plugin
 * only supplies the sentence. A missing host leaves a console line instead of
 * losing the message silently.
 */
export function toast(message: string, tone: ToastTone = 'error'): void {
  const push = uiKitServices()?.toast;
  if (push) push(message, tone);
  else console.info(`[plugin] ${message}`);
}
