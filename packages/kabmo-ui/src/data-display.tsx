/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The data-display kit: progress, key/value facts, code, diffs, timelines,
 * sparklines and a headline number.
 *
 * The palette's signal map is shared with Badge/Banner, so "warning" reads the
 * same in a meter as in a chip.
 */

import type { ComponentChildren } from 'preact';
import type { DisplayTone } from './display';

const BAR_TONE: Record<DisplayTone, string> = {
  neutral: 'bg-ink/40',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-error',
};

const pct = (value: number, max: number) => Math.min(100, Math.max(0, max <= 0 ? 0 : (value / max) * 100));

export interface ProgressBarProps {
  value: number;
  max?: number;
  label: string;
  tone?: DisplayTone;
  showValue?: boolean;
}

/** A determinate progress bar with its accessible value. */
export function ProgressBar({ value, max = 100, label, tone = 'info', showValue = false }: ProgressBarProps) {
  // ARIA's range is closed: a value above max or a NaN is an invalid control.
  const ceiling = Number.isFinite(max) && max > 0 ? max : 0;
  const now = Number.isFinite(value) ? Math.min(Math.max(0, value), ceiling) : 0;
  return (
    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between text-[10px] text-ink/50">
        <span>{label}</span>
        {showValue ? <span class="font-mono">{Math.round(pct(value, max))}%</span> : null}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={ceiling}
        aria-valuenow={now}
        class="h-1.5 w-full overflow-hidden rounded-full bg-ink/10"
      >
        <div class={`h-full rounded-full transition-[width] ${BAR_TONE[tone]}`} style={{ width: `${pct(value, max)}%` }} />
      </div>
    </div>
  );
}

export interface MeterProps {
  label: string;
  value: number;
  max: number;
  hint?: string;
  tone?: DisplayTone;
}

/** A compact labelled value with a bar; for a quota or a budget. */
export function Meter({ label, value, max, hint, tone = 'neutral' }: MeterProps) {
  return (
    <div class="flex flex-col gap-0.5">
      <div class="flex items-baseline justify-between gap-2">
        <span class="text-[10px] uppercase font-mono text-ink/40">{label}</span>
        <span class="font-mono text-[11px] text-ink/70">
          {value}
          {hint ? <span class="text-ink/40"> {hint}</span> : null}
        </span>
      </div>
      <div class="h-1 w-full overflow-hidden rounded-full bg-ink/10">
        <div class={`h-full ${BAR_TONE[tone]}`} style={{ width: `${pct(value, max)}%` }} />
      </div>
    </div>
  );
}

export interface DescriptionItem {
  term: string;
  description: ComponentChildren;
}

/** A two-column list of facts. */
export function DescriptionList({ items, columns = 1 }: { items: readonly DescriptionItem[]; columns?: 1 | 2 }) {
  return (
    <dl class={`grid gap-x-3 gap-y-1.5 ${columns === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {items.map((item) => (
        <div key={item.term} class="flex flex-col gap-0.5">
          <dt class="text-[10px] uppercase font-mono text-ink/40">{item.term}</dt>
          <dd class="text-xs text-ink">{item.description}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface KeyValueItem {
  label: string;
  value: ComponentChildren;
  hint?: string;
}

/** Machine facts: a label and a monospace value, one per row. */
export function KeyValueList({ items }: { items: readonly KeyValueItem[] }) {
  return (
    <dl class="flex flex-col gap-1">
      {items.map((item) => (
        <div key={item.label} class="flex items-baseline gap-2">
          <dt class="w-24 flex-none truncate text-[10px] uppercase font-mono text-ink/40">{item.label}</dt>
          <dd class="min-w-0 flex-1 break-all font-mono text-[11px] text-ink">{item.value}</dd>
          {item.hint ? <span class="flex-none text-[10px] text-ink/40">{item.hint}</span> : null}
        </div>
      ))}
    </dl>
  );
}

export interface CodeBlockProps {
  content: string;
  language?: string;
  wrap?: boolean;
}

/** A plain code block; syntax highlighting stays the host's pipeline. */
export function CodeBlock({ content, language, wrap = false }: CodeBlockProps) {
  return (
    <div class="flex flex-col overflow-hidden rounded-md border border-ink/15 bg-canvas">
      {language ? (
        <div class="border-b border-ink/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ink/40">{language}</div>
      ) : null}
      <pre class={`max-h-72 overflow-auto px-2 py-1.5 font-mono text-[10.5px] leading-[1.45] text-ink/85 ${wrap ? 'whitespace-pre-wrap break-words' : ''}`}>
        <code>{content}</code>
      </pre>
    </div>
  );
}

export interface DiffViewProps {
  diff: string;
  filename?: string;
}

/** A unified diff with added/removed/hunk lines marked by colour AND glyph. */
export function DiffView({ diff, filename }: DiffViewProps) {
  return (
    <div class="flex flex-col overflow-hidden rounded-md border border-ink/15 bg-canvas">
      {filename ? <div class="border-b border-ink/10 px-2 py-0.5 font-mono text-[10px] text-ink/55">{filename}</div> : null}
      <pre class="max-h-72 overflow-auto px-2 py-1.5 font-mono text-[10.5px] leading-[1.45]">
        <code>
          {diff.split('\n').map((line, index) => {
            const added = line.startsWith('+') && !line.startsWith('+++');
            const removed = line.startsWith('-') && !line.startsWith('---');
            const hunk = line.startsWith('@@');
            const tone = added ? 'text-success-text' : removed ? 'text-error-text' : hunk ? 'text-info-text' : 'text-ink/70';
            return (
              <span key={index} class={`block ${tone}`}>
                {line || ' '}
              </span>
            );
          })}
        </code>
      </pre>
    </div>
  );
}

export interface TimelineItemProps {
  title: string;
  description?: string;
  at?: string;
  tone?: DisplayTone;
  last?: boolean;
}

/** One event in a timeline, with its rail. */
export function TimelineItem({ title, description, at, tone = 'neutral', last = false }: TimelineItemProps) {
  const dot: Record<DisplayTone, string> = {
    neutral: 'bg-ink/30',
    info: 'bg-info',
    success: 'bg-success',
    warning: 'bg-warning',
    error: 'bg-error',
  };
  return (
    <li class="relative flex gap-2 pb-3 last:pb-0">
      <span class="relative flex w-3 flex-none justify-center">
        <span class={`mt-1 h-1.5 w-1.5 flex-none rounded-full ${dot[tone]}`} aria-hidden="true" />
        {last ? null : <span class="absolute top-3 bottom-0 w-px bg-ink/10" aria-hidden="true" />}
      </span>
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <div class="flex items-baseline gap-2">
          <span class="truncate text-xs text-ink">{title}</span>
          {at ? <span class="ml-auto flex-none font-mono text-[10px] text-ink/40">{at}</span> : null}
        </div>
        {description ? <span class="text-[11px] text-ink/55">{description}</span> : null}
      </div>
    </li>
  );
}

export interface TimelineEntry {
  id: string;
  title: string;
  description?: string;
  at?: string;
  tone?: DisplayTone;
}

/** An ordered list of events. */
export function Timeline({ items }: { items: readonly TimelineEntry[] }) {
  return (
    <ol class="flex flex-col">
      {items.map((item, index) => (
        <TimelineItem
          key={item.id}
          title={item.title}
          {...(item.description ? { description: item.description } : {})}
          {...(item.at ? { at: item.at } : {})}
          {...(item.tone ? { tone: item.tone } : {})}
          last={index === items.length - 1}
        />
      ))}
    </ol>
  );
}

export interface SparklineProps {
  values: readonly number[];
  ariaLabel: string;
  width?: number;
  height?: number;
  tone?: DisplayTone;
}

const SPARK_STROKE: Record<DisplayTone, string> = {
  neutral: 'var(--theme-ink-50)',
  info: 'var(--theme-info)',
  success: 'var(--theme-success)',
  warning: 'var(--theme-warning)',
  error: 'var(--theme-error)',
};

/** A tiny line chart; no axes, the shape is the fact. */
export function Sparkline({ values, ariaLabel, width = 96, height = 20, tone = 'info' }: SparklineProps) {
  if (values.length === 0) return <span role="img" aria-label={ariaLabel} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((value, index) => {
      const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width;
      const y = height - ((value - min) / span) * (height - 2) - 1;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg role="img" aria-label={ariaLabel} width={width} height={height} viewBox={`0 0 ${width} ${height}`} class="overflow-visible">
      <polyline points={points} fill="none" stroke={SPARK_STROKE[tone]} stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round" />
    </svg>
  );
}

export interface StatProps {
  label: string;
  value: ComponentChildren;
  delta?: string;
  hint?: string;
  tone?: DisplayTone;
}

const STAT_TONE: Record<DisplayTone, string> = {
  neutral: 'text-ink',
  info: 'text-info-text',
  success: 'text-success-text',
  warning: 'text-warning-text',
  error: 'text-error-text',
};

/** A headline number with its label and optional delta. */
export function Stat({ label, value, delta, hint, tone = 'neutral' }: StatProps) {
  return (
    <div class="flex flex-col gap-0.5">
      <span class="text-[10px] uppercase font-mono text-ink/40">{label}</span>
      <span class={`font-sans text-lg font-semibold ${STAT_TONE[tone]}`}>{value}</span>
      {delta || hint ? (
        <span class="text-[10px] text-ink/50">
          {delta ? <span class="font-mono">{delta}</span> : null}
          {delta && hint ? ' · ' : null}
          {hint}
        </span>
      ) : null}
    </div>
  );
}
