/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The feedback kit: the states a view can be in — an alert, an inline refusal,
 * a loading overlay, a status mark, a retry, progress in a toast, an empty
 * search result, a generic result page and an image with a fallback.
 */

import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button } from './buttons';
import { Badge, Spinner, type DisplayTone } from './display';
import { ProgressBar } from './data-display';

const TONE_TEXT: Record<DisplayTone, string> = {
  neutral: 'text-ink/70',
  info: 'text-info-text',
  success: 'text-success-text',
  warning: 'text-warning-text',
  error: 'text-error-text',
};

const TONE_DOT: Record<DisplayTone, string> = {
  neutral: 'bg-ink/40',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-error',
};

const TONE_BORDER: Record<DisplayTone, string> = {
  neutral: 'border-ink/20 bg-ink/5',
  info: 'border-info/35 bg-info/10',
  success: 'border-success/35 bg-success/10',
  warning: 'border-warning/40 bg-warning/10',
  error: 'border-error/40 bg-error/10',
};

export interface AlertProps {
  title?: string;
  tone?: DisplayTone;
  children: ComponentChildren;
  actions?: ComponentChildren;
}

/** A prominent message with an optional title and actions. */
export function Alert({ title, tone = 'info', children, actions }: AlertProps) {
  return (
    <div role="alert" class={`flex items-start gap-2 rounded-md border px-2.5 py-2 text-[11px] ${TONE_BORDER[tone]}`}>
      <div class="min-w-0 flex-1">
        {title ? <p class={`font-semibold ${TONE_TEXT[tone]}`}>{title}</p> : null}
        <div class="text-ink/70">{children}</div>
      </div>
      {actions ? <div class="flex flex-shrink-0 items-center gap-1">{actions}</div> : null}
    </div>
  );
}

/** A one-line validation refusal under a control. */
export function InlineError({ children }: { children: ComponentChildren }) {
  return (
    <p role="alert" class="text-[10px] text-error-text">
      {children}
    </p>
  );
}

export interface LoadingOverlayProps {
  label?: string;
}

/** A centred loading state over the current surface. */
export function LoadingOverlay({ label = 'Loading…' }: LoadingOverlayProps) {
  return (
    <div class="flex h-full min-h-0 w-full items-center justify-center gap-2 bg-paper/80 p-4">
      <Spinner size="sm" label={label} />
      <span class="text-[11px] text-ink/55">{label}</span>
    </div>
  );
}

export interface StatusDotProps {
  tone?: DisplayTone;
  label: string;
}

/** A coloured dot with an accessible name. */
export function StatusDot({ tone = 'neutral', label }: StatusDotProps) {
  return <span role="img" aria-label={label} title={label} class={`inline-block h-1.5 w-1.5 flex-none rounded-full ${TONE_DOT[tone]}`} />;
}

export interface StatusBadgeProps {
  tone?: DisplayTone;
  children: ComponentChildren;
}

/** A badge with the same tone's dot, so a state reads with and without colour. */
export function StatusBadge({ tone = 'neutral', children }: StatusBadgeProps) {
  return (
    <Badge tone={tone}>
      <span class={`mr-1 inline-block h-1.5 w-1.5 rounded-full ${TONE_DOT[tone]}`} aria-hidden="true" />
      {children}
    </Badge>
  );
}

export interface RetryButtonProps {
  onClick: () => void;
  label?: string;
  pending?: boolean;
}

/** The one retry control, with a pending state. */
export function RetryButton({ onClick, label = 'Retry', pending = false }: RetryButtonProps) {
  return (
    <Button size="xs" onClick={onClick} disabled={pending}>
      {pending ? 'Retrying…' : label}
    </Button>
  );
}

export interface ProgressToastProps {
  label: string;
  value: number;
  max?: number;
  tone?: DisplayTone;
  onDismiss?: () => void;
}

/** A toast-shaped progress card. */
export function ProgressToast({ label, value, max = 100, tone = 'info', onDismiss }: ProgressToastProps) {
  return (
    <div class="flex w-64 flex-col gap-1.5 rounded-lg border border-ink/15 bg-paper px-3 py-2 shadow-xl">
      <div class="flex items-center gap-2">
        <span class="truncate text-[11px] text-ink">{label}</span>
        {onDismiss ? (
          <button type="button" aria-label="Dismiss" onClick={onDismiss} class="ml-auto text-ink/40 hover:text-ink">
            ×
          </button>
        ) : null}
      </div>
      <ProgressBar label={label} value={value} max={max} tone={tone} />
    </div>
  );
}

export interface EmptySearchProps {
  query: string;
  message?: string;
  onClear?: () => void;
}

/** The empty state for a search that matched nothing. */
export function EmptySearch({ query, message, onClear }: EmptySearchProps) {
  return (
    <div class="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <p class="text-xs text-ink/55">{message ?? `No results for “${query}”.`}</p>
      {onClear ? <Button size="xs" onClick={onClear}>Clear search</Button> : null}
    </div>
  );
}

export interface ResultStateProps {
  title: string;
  description?: string;
  tone?: DisplayTone;
  action?: ComponentChildren;
  children?: ComponentChildren;
}

/** A generic result page: a headline, an explanation and one action. */
export function ResultState({ title, description, tone = 'neutral', action, children }: ResultStateProps) {
  return (
    <div class="flex h-full min-h-0 flex-col items-center justify-center gap-2 p-6 text-center">
      <StatusDot tone={tone} label={title} />
      <p class={`text-sm font-semibold ${TONE_TEXT[tone]}`}>{title}</p>
      {description ? <p class="max-w-sm text-[11px] text-ink/55">{description}</p> : null}
      {children}
      {action ? <div class="mt-1 flex items-center gap-1">{action}</div> : null}
    </div>
  );
}

export interface ImageProps {
  src: string;
  alt: string;
  fallback?: string;
  className?: string;
}

/** An image that shows a text fallback when it cannot load. */
export function Image({ src, alt, fallback, className }: ImageProps) {
  // The SOURCE that failed, not a boolean: a new `src` is a new attempt, and
  // the fallback must not stick after one broken URL.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = failedSrc === src;
  if (failed) {
    return (
      <span class={`inline-flex items-center justify-center rounded border border-ink/15 bg-ink/5 px-2 py-1 text-[10px] text-ink/45 ${className ?? ''}`}>
        {fallback ?? alt}
      </span>
    );
  }
  return <img src={src} alt={alt} class={className} onError={() => setFailedSrc(src)} />;
}
