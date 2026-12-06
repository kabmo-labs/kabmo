/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The display kit: a card family, badges/chips, avatars and the two loading
 * marks. These are the pieces a plugin repeats most often, and the ones whose
 * border, radius and tone had drifted the most between panels.
 */

import type { ComponentChildren } from 'preact';
import { fromNestedControl, keyFromNestedControl } from './dom-guard';

export interface CardProps {
  children: ComponentChildren;
  selected?: boolean;
  onClick?: () => void;
  /** A card that can be dragged (a board tile). */
  draggable?: boolean;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  ariaLabel?: string;
  /** Layout only — the frame, padding and border stay the card's. */
  className?: string;
}

/** A bordered surface. A click makes the whole card the target. */
export function Card({
  children,
  selected = false,
  onClick,
  draggable = false,
  onDragStart,
  onDragEnd,
  ariaLabel,
  className,
}: CardProps) {
  const frame = `flex flex-col rounded-lg border bg-paper transition-colors ${
    selected ? 'border-ink/40' : 'border-ink/15'
  } ${onClick ? 'cursor-pointer hover:border-ink/30' : ''} ${className ?? ''}`;
  const canDrag = draggable || Boolean(onDragStart) || Boolean(onDragEnd);
  const dragProps = {
    draggable: canDrag ? true : undefined,
    onDragStart: canDrag ? () => onDragStart?.() : undefined,
    onDragEnd: canDrag ? () => onDragEnd?.() : undefined,
  };
  if (!onClick) {
    return (
      <div class={frame} aria-label={ariaLabel} draggable={dragProps.draggable} onDragStart={dragProps.onDragStart} onDragEnd={dragProps.onDragEnd}>
        {children}
      </div>
    );
  }
  return (
    <div
      class={frame}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      onClick={(event) => {
        // A button in the card's content keeps its own click; the whole-card
        // target must not also fire.
        if (fromNestedControl(event)) return;
        onClick();
      }}
      draggable={dragProps.draggable}
      onDragStart={dragProps.onDragStart}
      onDragEnd={dragProps.onDragEnd}
      onKeyDown={(event) => {
        if (keyFromNestedControl(event)) return;
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onClick();
      }}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  title: string;
  description?: string;
  actions?: ComponentChildren;
}

/** A card's title row. */
export function CardHeader({ title, description, actions }: CardHeaderProps) {
  return (
    <div class="flex items-start gap-2 border-b border-ink/10 px-2.5 py-2">
      <div class="flex min-w-0 flex-col gap-0.5">
        <p class="truncate text-xs font-semibold text-ink">{title}</p>
        {description ? <p class="truncate text-[10px] text-ink/50">{description}</p> : null}
      </div>
      {actions ? <div class="ml-auto flex flex-shrink-0 items-center gap-1">{actions}</div> : null}
    </div>
  );
}

/** A card's content. */
export function CardBody({ children }: { children: ComponentChildren }) {
  return <div class="min-h-0 flex-1 px-2.5 py-2">{children}</div>;
}

/** A card's trailing actions. */
export function CardFooter({ children }: { children: ComponentChildren }) {
  return <div class="flex items-center gap-2 border-t border-ink/10 px-2.5 py-2">{children}</div>;
}

export type DisplayTone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

const TONE: Record<DisplayTone, string> = {
  neutral: 'border-ink/15 bg-ink/5 text-ink/70',
  info: 'border-info/35 bg-info/10 text-info-text',
  success: 'border-success/35 bg-success/10 text-success-text',
  warning: 'border-warning/40 bg-warning/10 text-warning-text',
  error: 'border-error/40 bg-error/10 text-error-text',
};

export interface BadgeProps {
  children: ComponentChildren;
  tone?: DisplayTone;
}

/** A short state or count. */
export function Badge({ children, tone = 'neutral' }: BadgeProps) {
  return (
    <span class={`inline-flex items-center rounded border px-1.5 py-px text-[10px] font-medium ${TONE[tone]}`}>
      {children}
    </span>
  );
}

export interface ChipProps {
  children: ComponentChildren;
  tone?: DisplayTone;
  onRemove?: () => void;
}

/** A removable token. */
export function Chip({ children, tone = 'neutral', onRemove }: ChipProps) {
  return (
    <span class={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] ${TONE[tone]}`}>
      {children}
      {onRemove ? (
        <button type="button" aria-label={`Remove ${String(children)}`} onClick={onRemove} class="cursor-pointer text-ink/40 hover:text-ink">
          ×
        </button>
      ) : null}
    </span>
  );
}

export interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md';
}

const AVATAR_SIZE = { xs: 'h-5 w-5 text-[10px]', sm: 'h-6 w-6 text-[10px]', md: 'h-8 w-8 text-xs' };

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words[0]?.[0] ?? '?').toUpperCase() + (words[1]?.[0]?.toUpperCase() ?? '');
}

/** A person or agent mark; initials when there is no image. */
export function Avatar({ name, src, size = 'sm' }: AvatarProps) {
  return (
    <span
      role="img"
      class={`inline-flex flex-none items-center justify-center overflow-hidden rounded-full border border-ink/15 bg-ink/5 font-medium text-ink/70 ${AVATAR_SIZE[size]}`}
      title={name}
      aria-label={name}
    >
      {src ? <img src={src} alt="" class="h-full w-full object-cover" /> : initials(name)}
    </span>
  );
}

export interface AvatarGroupProps {
  people: ReadonlyArray<{ name: string; src?: string }>;
  max?: number;
  size?: 'xs' | 'sm' | 'md';
}

/** Overlapping avatars with a `+N` tail. */
export function AvatarGroup({ people, max = 3, size = 'sm' }: AvatarGroupProps) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span class="flex items-center -space-x-1">
      {shown.map((person, index) => (
        <Avatar key={`${person.name}-${index}`} name={person.name} {...(person.src ? { src: person.src } : {})} size={size} />
      ))}
      {rest > 0 ? <span class={`inline-flex items-center justify-center rounded-full border border-ink/15 bg-paper font-mono text-ink/50 ${AVATAR_SIZE[size]}`}>+{rest}</span> : null}
    </span>
  );
}

export interface SkeletonProps {
  widthClass?: string;
  heightClass?: string;
}

/** A loading placeholder with the kit's pulse. */
export function Skeleton({ widthClass = 'w-full', heightClass = 'h-3' }: SkeletonProps) {
  return <span aria-hidden="true" class={`inline-block animate-pulse rounded bg-ink/10 ${widthClass} ${heightClass}`} />;
}

export interface SpinnerProps {
  /** Accessible label for a standalone spinner. */
  label?: string;
  size?: 'xs' | 'sm' | 'md';
}

const SPINNER_SIZE = { xs: 'h-3 w-3 border', sm: 'h-4 w-4 border-2', md: 'h-6 w-6 border-2' };

/** A rotating ring. */
export function Spinner({ label = 'Loading', size = 'sm' }: SpinnerProps) {
  return (
    <span role="status" aria-label={label} class={`inline-block animate-spin rounded-full border-ink/20 border-t-ink/60 ${SPINNER_SIZE[size]}`} />
  );
}
