/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The input kit's editable controls: a type-ahead picker and a tag field.
 *
 * Split from `inputs.tsx` only to stay under the file ceiling; both are
 * re-exported by the public components entry.
 */

import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { FIELD_CLASS } from './inputs';

export interface ComboboxOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

export interface ComboboxProps {
  value: string;
  options: readonly ComboboxOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel: string;
  disabled?: boolean;
}

/** An editable picker: type to filter, click a row to commit. */
export function Combobox({ value, options, onChange, placeholder, ariaLabel, disabled }: ComboboxProps) {
  const [query, setQuery] = useState<string | null>(null);
  const selected = options.find((option) => option.value === value);
  const shown = useMemo(() => {
    const needle = (query ?? '').trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) => `${option.label} ${option.value} ${option.hint ?? ''}`.toLowerCase().includes(needle));
  }, [options, query]);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);

  // A list that outlives the click that dismissed it covers the field below.
  // Pointerdown (not click) is what a click outside is delivered as when the
  // press starts elsewhere and the pointer is released over the list.
  useEffect(() => {
    const doc = globalThis.document;
    if (query === null) return;
    const onDown = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setQuery(null);
    };
    document.addEventListener('pointerdown', onDown);
    return () => doc.removeEventListener('pointerdown', onDown);
  }, [query]);

  return (
    <div class="relative" ref={box}>
      <input
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={query !== null}
        aria-controls={listId}
        value={query ?? selected?.label ?? value}
        placeholder={placeholder}
        disabled={disabled}
        onFocus={() => setQuery('')}
        onInput={(event) => setQuery(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setQuery(null);
        }}
        class={FIELD_CLASS}
      />
      {query !== null ? (
        <ul id={listId} role="listbox" class="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-md border border-ink/15 bg-paper py-1 shadow-lg">
          {shown.length === 0 ? <li class="px-2 py-1 text-[11px] text-ink/45">No matches</li> : null}
          {shown.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                disabled={option.disabled}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(option.value);
                  setQuery(null);
                }}
                class={`flex w-full flex-col gap-0.5 px-2 py-1 text-left text-xs hover:bg-ink/5 disabled:cursor-default disabled:opacity-40 ${
                  option.value === value ? 'bg-ink/8 font-medium text-ink' : 'text-ink/80'
                }`}
              >
                {option.label}
                {option.hint ? <span class="text-[10px] text-ink/45">{option.hint}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export interface TagsInputProps {
  value: readonly string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  ariaLabel: string;
  disabled?: boolean;
}

/** A list of free-form tags; Enter adds, Backspace on an empty field removes. */
export function TagsInput({ value, onChange, placeholder = 'Add a tag…', ariaLabel, disabled }: TagsInputProps) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const tag = draft.trim();
    if (!tag || value.includes(tag)) return;
    onChange([...value, tag]);
    setDraft('');
  };

  return (
    <div class="flex flex-wrap items-center gap-1 rounded-md border border-ink/15 bg-canvas p-1.5">
      {value.map((tag) => (
        <span key={tag} class="inline-flex items-center gap-1 rounded border border-ink/15 bg-paper px-1.5 py-0.5 text-[11px] text-ink">
          {tag}
          <button
            type="button"
            aria-label={`Remove ${tag}`}
            disabled={disabled}
            onClick={() => onChange(value.filter((entry) => entry !== tag))}
            class="cursor-pointer text-ink/40 hover:text-ink disabled:cursor-default"
          >
            ×
          </button>
        </span>
      ))}
      <input
        value={draft}
        placeholder={placeholder}
        aria-label={ariaLabel}
        disabled={disabled}
        onInput={(event) => setDraft(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            add();
          } else if (event.key === 'Backspace' && draft === '' && value.length > 0) {
            onChange(value.slice(0, -1));
          }
        }}
        class="min-w-24 flex-1 bg-transparent px-1 py-0.5 text-xs text-ink placeholder-ink/35 focus:outline-none"
      />
    </div>
  );
}
