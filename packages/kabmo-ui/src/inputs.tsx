/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The input kit: controls that hold a value.
 *
 * Each one owns its frame (label, border, focus, disabled) so a plugin never
 * re-declares `rounded border border-ink/15 px-2 py-1.5 text-xs`. Controlled
 * through value + onChange, like every host control.
 */

import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';

export const FIELD_CLASS =
  'w-full rounded-md border border-ink/15 bg-canvas px-2 py-1.5 text-xs text-ink placeholder-ink/35 focus:border-ink/40 focus:outline-none disabled:cursor-default disabled:opacity-50';
export const LABEL_CLASS = 'text-[10px] uppercase font-mono text-ink/40';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}

/** A two-state control drawn as a track and a knob. */
export function Switch({ checked, onChange, ariaLabel, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      class={`relative inline-flex h-5 w-9 flex-none cursor-pointer items-center rounded-full border transition-colors disabled:cursor-default disabled:opacity-40 ${
        checked ? 'border-ink bg-ink' : 'border-ink/20 bg-canvas'
      }`}
    >
      <span
        class={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
          checked ? 'translate-x-4 bg-paper' : 'translate-x-0.5 bg-ink/40'
        }`}
      />
    </button>
  );
}

export interface ToggleProps {
  pressed: boolean;
  onChange: (pressed: boolean) => void;
  ariaLabel: string;
  children: ComponentChildren;
  disabled?: boolean;
}

/** A text/icon button that keeps a pressed state. */
export function Toggle({ pressed, onChange, ariaLabel, children, disabled }: ToggleProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!pressed)}
      class={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-xs transition-colors disabled:cursor-default disabled:opacity-40 ${
        pressed ? 'border-ink bg-ink text-paper' : 'border-ink/15 text-ink hover:bg-ink/5'
      }`}
    >
      {children}
    </button>
  );
}

export interface RadioOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

export interface RadioGroupProps {
  legend: string;
  value: string;
  options: readonly RadioOption[];
  onChange: (value: string) => void;
  name?: string;
}

/** A labelled, mutually exclusive choice. The native radio keeps the keyboard. */
export function RadioGroup({ legend, value, options, onChange, name }: RadioGroupProps) {
  const generated = useId();
  const groupName = name ?? generated;
  return (
    <fieldset class="flex flex-col gap-1">
      <legend class={LABEL_CLASS}>{legend}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          class={`flex cursor-pointer items-start gap-2 rounded border px-2.5 py-2 transition-colors ${
            option.disabled ? 'cursor-default opacity-40' : 'hover:bg-ink/5'
          } ${value === option.value ? 'border-ink/40 bg-ink/5' : 'border-ink/15'}`}
        >
          <input
            type="radio"
            class="mt-0.5 accent-ink"
            name={groupName}
            value={option.value}
            checked={value === option.value}
            disabled={option.disabled}
            onChange={() => onChange(option.value)}
          />
          <span class="flex flex-col gap-0.5">
            <span class="text-xs text-ink">{option.label}</span>
            {option.hint ? <span class="text-[10px] text-ink/50">{option.hint}</span> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export interface SliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}

/** A range input with its value shown. */
export function Slider({ label, value, onChange, min = 0, max = 100, step = 1, disabled }: SliderProps) {
  const id = useId();
  return (
    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between">
        <label for={id} class={LABEL_CLASS}>
          {label}
        </label>
        <span class="font-mono text-[10px] text-ink/55">{value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        class="w-full accent-ink disabled:cursor-default disabled:opacity-50"
      />
    </div>
  );
}

export interface NumberInputProps {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  hint?: string;
  disabled?: boolean;
}

/** A labelled numeric field. Empty means `null`, not zero. */
export function NumberInput({ label, value, onChange, min, max, step, placeholder, hint, disabled }: NumberInputProps) {
  const id = useId();
  return (
    <div class="flex flex-col gap-1">
      <label for={id} class={LABEL_CLASS}>
        {label}
      </label>
      <input
        id={id}
        type="number"
        value={value ?? ''}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        disabled={disabled}
        onInput={(event) => {
          const raw = event.currentTarget.value;
          onChange(raw === '' ? null : Number(raw));
        }}
        class={FIELD_CLASS}
      />
      {hint ? <span class="text-[10px] text-ink/50">{hint}</span> : null}
    </div>
  );
}

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel: string;
  disabled?: boolean;
}

/** A search field that keeps the engine's clear affordance. */
export function SearchInput({ value, onChange, placeholder = 'Search…', ariaLabel, disabled }: SearchInputProps) {
  return (
    <input
      type="search"
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      disabled={disabled}
      onInput={(event) => onChange(event.currentTarget.value)}
      class={FIELD_CLASS}
    />
  );
}

export interface TextFieldProps {
  label: string;
  value: string;
  onInput: (value: string) => void;
  placeholder?: string;
  hint?: string;
  disabled?: boolean;
  type?: 'text' | 'email' | 'url' | 'password';
}

/** A labelled single-line field. */
export function TextField({ label, value, onInput, placeholder, hint, disabled, type = 'text' }: TextFieldProps) {
  const id = useId();
  return (
    <div class="flex flex-col gap-1">
      <label for={id} class={LABEL_CLASS}>
        {label}
      </label>
      <input
        id={id}
        {...(type === 'email'
          ? { type: 'email' as const }
          : type === 'url'
            ? { type: 'url' as const }
            : type === 'password'
              ? { type: 'password' as const }
              : { type: 'text' as const })}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onInput={(event) => onInput(event.currentTarget.value)}
        class={FIELD_CLASS}
      />
      {hint ? <span class="text-[10px] text-ink/50">{hint}</span> : null}
    </div>
  );
}
