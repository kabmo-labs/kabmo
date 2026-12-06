/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The form kit: fields, actions and the pickers that are a native input.
 *
 * Every control here is controlled and labelled the same way, so a plugin form
 * is a stack of kit fields rather than ten local label/input pairs.
 */

import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import { FIELD_CLASS, LABEL_CLASS } from './inputs';

export interface FormFieldProps {
  id?: string;
  label: string;
  hint?: string;
  error?: string;
  children: ComponentChildren;
}

/** A label, a control, and the two kinds of message under it. */
export function FormField({ id, label, hint, error, children }: FormFieldProps) {
  return (
    <div class="flex flex-col gap-1">
      {/* An implicit label owns the control it wraps, so the association does
          not depend on the caller also putting `fieldId` on the child. */}
      <label class="flex flex-col gap-1" {...(id ? { for: id } : {})}>
        <span class={LABEL_CLASS}>{label}</span>
        {children}
      </label>
      {hint && !error ? <FieldHint>{hint}</FieldHint> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  );
}

/** The trailing row of a form. */
export function FormActions({ children }: { children: ComponentChildren }) {
  return <div class="flex items-center justify-end gap-2 border-t border-ink/10 pt-3">{children}</div>;
}

/** A quiet explanation under a field. */
export function FieldHint({ children }: { children: ComponentChildren }) {
  return <span class="text-[10px] text-ink/50">{children}</span>;
}

/** A refusal under a field. */
export function FieldError({ children }: { children: ComponentChildren }) {
  return (
    <span role="alert" class="text-[10px] text-error-text">
      {children}
    </span>
  );
}

export interface InputGroupProps {
  prefix?: ComponentChildren;
  suffix?: ComponentChildren;
  children: ComponentChildren;
}

/** A control with a fixed mark on either side (`https://`, `.json`). */
export function InputGroup({ prefix, suffix, children }: InputGroupProps) {
  return (
    <div class="flex items-center gap-1 rounded-md border border-ink/15 bg-canvas px-1.5 py-1">
      {prefix ? <span class="flex-shrink-0 font-mono text-[10px] text-ink/40">{prefix}</span> : null}
      <div class="min-w-0 flex-1">{children}</div>
      {suffix ? <span class="flex-shrink-0 font-mono text-[10px] text-ink/40">{suffix}</span> : null}
    </div>
  );
}

export interface StepperProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}

/** A number with explicit decrement/increment controls. */
export function Stepper({ label, value, onChange, min = -Infinity, max = Infinity, step = 1, disabled }: StepperProps) {
  const id = useId();
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  return (
    <div class="flex flex-col gap-1">
      <label for={id} class={LABEL_CLASS}>
        {label}
      </label>
      <div class="flex items-center gap-1">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={disabled || value <= min}
          onClick={() => onChange(clamp(value - step))}
          class="flex h-7 w-7 flex-none items-center justify-center rounded border border-ink/15 text-ink/60 hover:bg-ink/5 disabled:cursor-default disabled:opacity-40"
        >
          −
        </button>
        <input
          id={id}
          type="number"
          value={value}
          min={min === -Infinity ? undefined : min}
          max={max === Infinity ? undefined : max}
          step={step}
          disabled={disabled}
          onInput={(event) => {
            const raw = event.currentTarget.value;
            // An empty field is mid-edit, not zero, and a half-typed exponent
            // is `NaN`. Writing either into state turns the control into one
            // that types back at the user.
            if (raw === '') return;
            const next = Number(raw);
            if (!Number.isFinite(next)) return;
            onChange(clamp(next));
          }}
          class={`${FIELD_CLASS} text-center font-mono`}
        />
        <button
          type="button"
          aria-label={`Increase ${label}`}
          disabled={disabled || value >= max}
          onClick={() => onChange(clamp(value + step))}
          class="flex h-7 w-7 flex-none items-center justify-center rounded border border-ink/15 text-ink/60 hover:bg-ink/5 disabled:cursor-default disabled:opacity-40"
        >
          +
        </button>
      </div>
    </div>
  );
}

export interface FileInputProps {
  label: string;
  accept?: string;
  multiple?: boolean;
  onChange: (files: File[]) => void;
  disabled?: boolean;
}

/** A labelled file picker; the engine's own control stays, restyled. */
export function FileInput({ label, accept, multiple, onChange, disabled }: FileInputProps) {
  const id = useId();
  return (
    <div class="flex flex-col gap-1">
      <label for={id} class={LABEL_CLASS}>
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => onChange([...(event.currentTarget.files ?? [])])}
        class="block w-full cursor-pointer text-[11px] text-ink/60 file:mr-2 file:cursor-pointer file:rounded file:border file:border-ink/15 file:bg-paper file:px-2 file:py-1 file:text-[11px] file:text-ink disabled:cursor-default disabled:opacity-50"
      />
    </div>
  );
}

export interface ColorPickerProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** A colour input with the hex beside it. */
export function ColorPicker({ label, value, onChange, disabled }: ColorPickerProps) {
  const id = useId();
  return (
    <div class="flex flex-col gap-1">
      <label for={id} class={LABEL_CLASS}>
        {label}
      </label>
      <div class="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={value}
          disabled={disabled}
          onInput={(event) => onChange(event.currentTarget.value)}
          class="h-7 w-9 flex-none cursor-pointer rounded border border-ink/15 bg-canvas p-0.5 disabled:cursor-default disabled:opacity-50"
        />
        <input
          type="text"
          value={value}
          aria-label={`${label} hex value`}
          disabled={disabled}
          onInput={(event) => onChange(event.currentTarget.value)}
          class={`${FIELD_CLASS} font-mono`}
        />
      </div>
    </div>
  );
}

export interface DatePickerProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
}

/** A native date field (`YYYY-MM-DD`). */
export function DatePicker({ label, value, onChange, min, max, disabled }: DatePickerProps) {
  const id = useId();
  return (
    <div class="flex flex-col gap-1">
      <label for={id} class={LABEL_CLASS}>
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        onInput={(event) => onChange(event.currentTarget.value)}
        class={FIELD_CLASS}
      />
    </div>
  );
}

export interface TimePickerProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** A native time field (`HH:MM`). */
export function TimePicker({ label, value, onChange, disabled }: TimePickerProps) {
  const id = useId();
  return (
    <div class="flex flex-col gap-1">
      <label for={id} class={LABEL_CLASS}>
        {label}
      </label>
      <input
        id={id}
        type="time"
        value={value}
        disabled={disabled}
        onInput={(event) => onChange(event.currentTarget.value)}
        class={FIELD_CLASS}
      />
    </div>
  );
}
