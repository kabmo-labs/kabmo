/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The surfaces that sit beside the panel: a side sheet and a segmented control.
 *
 * Split from `components.tsx` when the panel kit grew past the one-file limit;
 * the public import path did not change — `@kabmo-labs/kabmo-ui/components`
 * re-exports both.
 */

import type { ComponentChildren } from 'preact';

interface SheetProps {
  title: string;
  /** A short fact beside the name (an id, a count). */
  meta?: ComponentChildren;
  /** Controls before the close button. */
  actions?: ComponentChildren;
  onClose: () => void;
  children: ComponentChildren;
  footer?: ComponentChildren;
  /** Wide-screen width; the phone gets the full width below `md`. */
  widthClass?: string;
}

/**
 * A side sheet: the panel's own detail surface.
 *
 * Same title metrics as `PanelHeader`, same close affordance, same scroll and
 * footer rules. The Kanban card and stage sheets are the first users; their
 * headers, borders and close buttons had each been written twice.
 */
export function Sheet({
  title,
  meta,
  actions,
  onClose,
  children,
  footer,
  widthClass = 'md:w-[420px]',
}: SheetProps) {
  return (
    <aside class={`flex h-full min-h-0 w-full flex-col border-l border-ink/10 bg-paper text-ink md:flex-none ${widthClass}`}>
      <header class="flex h-10 flex-none items-center gap-2 border-b border-ink/10 px-3 select-none">
        <span class="truncate text-xs font-semibold uppercase tracking-wider text-ink">{title}</span>
        {meta ? <span class="flex min-w-0 items-center gap-1 text-[10px] text-ink/45">{meta}</span> : null}
        <div class="ml-auto flex flex-shrink-0 items-center gap-0.5">
          {actions}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            class="rounded-md p-1.5 text-ink/40 hover:bg-ink/5 hover:text-ink transition-colors cursor-pointer"
          >
            ×
          </button>
        </div>
      </header>
      <div class="flex-1 min-h-0 overflow-y-auto scrollbar-overlay-container">{children}</div>
      {footer ? <footer class="flex h-11 flex-none items-center gap-2 border-t border-ink/10 px-3">{footer}</footer> : null}
    </aside>
  );
}

interface SegmentedOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SegmentedProps {
  value: string;
  options: readonly SegmentedOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
}

/**
 * A single-choice segment, for a small fixed set of lenses or states.
 *
 * The Forge state filter and the Kanban lens had drawn the same idea as two
 * different controls (rounded chips vs a bordered segment). This is one.
 */
export function Segmented({ value, options, onChange, ariaLabel }: SegmentedProps) {
  return (
    <div class="flex flex-shrink-0 items-center gap-1 rounded-lg border border-ink/10 bg-ink/5 p-0.5" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={option.disabled}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          class={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition-colors disabled:cursor-default disabled:opacity-40 ${
            option.value === value ? 'bg-paper text-ink shadow-2xs' : 'text-ink/60 hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

interface SectionProps {
  /** The group's name, drawn as its legend. */
  legend: string;
  children: ComponentChildren;
  /** Layout only — a divider above the group, a step between rows. */
  className?: string;
}

/** A grouped block of fields with the kit's micro-header. */
export function Section({ legend, children, className }: SectionProps) {
  return (
    <fieldset class={`flex flex-col gap-2 ${className ?? ''}`}>
      <legend class="text-[10px] uppercase font-mono text-ink/40">{legend}</legend>
      {children}
    </fieldset>
  );
}

interface ColumnHeaderProps {
  title: string;
  /** A count or a short state beside the name. */
  count?: ComponentChildren;
  /** A chip after the count — "session" on a Kanban lane. */
  meta?: ComponentChildren;
  /** The column's trailing control (usually its add button). */
  actions?: ComponentChildren;
}

/** A header for a column inside a panel — one lane, one list. 40px, like a panel row. */
export function ColumnHeader({ title, count, meta, actions }: ColumnHeaderProps) {
  return (
    <header class="flex h-10 flex-none items-center gap-1.5 px-3 select-none">
      <span class="truncate text-xs font-medium text-ink">{title}</span>
      {count ? <span class="text-[11px] text-ink/45">{count}</span> : null}
      {meta}
      {actions ? <div class="ml-auto flex items-center gap-0.5">{actions}</div> : null}
    </header>
  );
}

interface ListRowProps {
  children: ComponentChildren;
  /** Omit for a non-interactive row. */
  onClick?: () => void;
  selected?: boolean;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  /** Extra data-* attributes the host's tests or CSS key on. */
  data?: Record<string, string>;
  /** Layout only; padding, border and hover belong to the row. */
  className?: string;
}

/**
 * One row in a list.
 *
 * The frame — padding, separator, hover and selected state — is the kit's; the
 * row's own content and layout are the caller's. The Forge and Actions lists
 * had drawn the same frame with slightly different padding and hover values.
 */
export function ListRow({
  children,
  onClick,
  selected = false,
  disabled,
  title,
  ariaLabel,
  data,
  className,
}: ListRowProps) {
  const frame = `flex w-full flex-col gap-0.5 border-b border-ink/5 px-3 py-2 text-left transition-colors ${
    selected ? 'bg-ink/8' : 'hover:bg-ink/5'
  } ${className ?? ''}`;

  if (!onClick) {
    return (
      <div class={frame} {...(data ?? {})}>
        {children}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-current={selected ? 'true' : undefined}
      class={`${frame} cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20 disabled:cursor-default disabled:opacity-50`}
      {...(data ?? {})}
    >
      {children}
    </button>
  );
}
