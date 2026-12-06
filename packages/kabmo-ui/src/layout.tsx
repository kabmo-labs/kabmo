/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The layout kit: stacks, grids, a split, scrolling, sticky headers and the
 * small utilities a panel needs (divider, key cap, copy, file mark).
 */

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button } from './buttons';

export interface StackProps {
  children: ComponentChildren;
  direction?: 'row' | 'column';
  gap?: 0 | 1 | 2 | 3 | 4;
  align?: 'start' | 'center' | 'end' | 'stretch';
  className?: string;
}

const GAP = { 0: 'gap-0', 1: 'gap-1', 2: 'gap-2', 3: 'gap-3', 4: 'gap-4' } as const;
const ALIGN = { start: 'items-start', center: 'items-center', end: 'items-end', stretch: 'items-stretch' } as const;

/** A one-dimensional flex layout. */
export function Stack({ children, direction = 'column', gap = 2, align = 'stretch', className }: StackProps) {
  return (
    <div class={`flex min-h-0 ${direction === 'row' ? 'flex-row' : 'flex-col'} ${GAP[gap]} ${ALIGN[align]} ${className ?? ''}`}>
      {children}
    </div>
  );
}

export interface GridProps {
  children: ComponentChildren;
  columns?: number;
  gap?: 0 | 1 | 2 | 3 | 4;
  className?: string;
}

/** An equal-column grid; the column count is literal so it needs no Tailwind lookup. */
export function Grid({ children, columns = 2, gap = 2, className }: GridProps) {
  return (
    <div
      class={`grid min-h-0 ${GAP[gap]} ${className ?? ''}`}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, columns)}, minmax(0, 1fr))` }}
    >
      {children}
    </div>
  );
}

export interface SplitPaneProps {
  children: ComponentChildren;
  direction?: 'row' | 'column';
  /** Share of the first pane, 0–1. */
  split?: number;
}

/** A fixed two-pane split; use `ResizablePanel` when the reader may drag it. */
export function SplitPane({ children, direction = 'row', split = 0.5 }: SplitPaneProps) {
  const panes = Array.isArray(children) ? children : [children];
  const fraction = Math.min(0.9, Math.max(0.1, split));
  return (
    <div class={`flex h-full min-h-0 w-full ${direction === 'row' ? 'flex-row' : 'flex-col'}`}>
      <div class="min-h-0 min-w-0 overflow-hidden" style={{ flexBasis: `${fraction * 100}%` }}>
        {panes[0]}
      </div>
      <div class={`flex-none bg-ink/10 ${direction === 'row' ? 'w-px' : 'h-px'}`} />
      <div class="min-h-0 min-w-0 flex-1 overflow-hidden">{panes[1]}</div>
    </div>
  );
}

export interface ResizablePanelProps {
  children: ComponentChildren;
  direction?: 'row' | 'column';
  initial?: number;
  min?: number;
  max?: number;
}

/** A two-pane split with a draggable divider, keyboard-adjustable. */
export function ResizablePanel({ children, direction = 'row', initial = 0.5, min = 0.2, max = 0.8 }: ResizablePanelProps) {
  const panes = Array.isArray(children) ? children : [children];
  const [split, setSplit] = useState(Math.min(max, Math.max(min, initial)));
  const ref = useRef<HTMLDivElement>(null);
  const clamp = (next: number) => Math.min(max, Math.max(min, next));

  const move = (clientX: number, clientY: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const ratio = direction === 'row' ? (clientX - box.left) / box.width : (clientY - box.top) / box.height;
    setSplit(clamp(ratio));
  };

  return (
    <div ref={ref} class={`flex h-full min-h-0 w-full ${direction === 'row' ? 'flex-row' : 'flex-col'}`}>
      <div class="min-h-0 min-w-0 overflow-hidden" style={{ flexBasis: `${split * 100}%` }}>
        {panes[0]}
      </div>
      <div
        role="separator"
        aria-orientation={direction === 'row' ? 'vertical' : 'horizontal'}
        aria-valuenow={Math.round(split * 100)}
        aria-valuemin={Math.round(min * 100)}
        aria-valuemax={Math.round(max * 100)}
        tabIndex={0}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          const onMove = (moveEvent: PointerEvent) => move(moveEvent.clientX, moveEvent.clientY);
          // `pointercancel` is the gesture being taken away (a window blur, a
          // touch turned into a scroll). Without it the listeners outlive the
          // drag and the divider keeps following the pointer.
          const stop = () => {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', stop);
            document.removeEventListener('pointercancel', stop);
          };
          onMove(event as unknown as PointerEvent);
          document.addEventListener('pointermove', onMove);
          document.addEventListener('pointerup', stop);
          document.addEventListener('pointercancel', stop);
        }}
        onKeyDown={(event) => {
          const delta = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -0.05 : event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 0.05 : 0;
          if (delta === 0) return;
          event.preventDefault();
          setSplit((value) => clamp(value + delta));
        }}
        class={`flex-none items-center justify-center bg-ink/10 hover:bg-ink/25 focus-visible:bg-ink/25 focus-visible:outline-none ${
          direction === 'row' ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize'
        }`}
      />
      <div class="min-h-0 min-w-0 flex-1 overflow-hidden">{panes[1]}</div>
    </div>
  );
}

export interface ScrollAreaProps {
  children: ComponentChildren;
  /** Also allow horizontal scrolling. */
  horizontal?: boolean;
  className?: string;
}

/** The one scrolling region; `scrollbar-overlay-container` is the host's chrome. */
export function ScrollArea({ children, horizontal = false, className }: ScrollAreaProps) {
  return (
    <div
      class={`min-h-0 min-w-0 ${horizontal ? 'overflow-auto' : 'overflow-y-auto overflow-x-hidden'} scrollbar-overlay-container ${className ?? ''}`}
    >
      {children}
    </div>
  );
}

/** A header that stays at the top of its scroll container. */
export function StickyHeader({ children, className }: { children: ComponentChildren; className?: string }) {
  return <div class={`sticky top-0 z-10 bg-paper ${className ?? ''}`}>{children}</div>;
}

export interface DividerProps {
  orientation?: 'horizontal' | 'vertical';
  label?: string;
}

/** A separator, optionally named. */
export function Divider({ orientation = 'horizontal', label }: DividerProps) {
  if (orientation === 'vertical') return <span role="separator" aria-orientation="vertical" class="mx-1 h-4 w-px flex-none bg-ink/10" />;
  if (label) {
    return (
      <div role="separator" class="flex items-center gap-2 text-[10px] uppercase tracking-wider text-ink/35">
        <span class="h-px flex-1 bg-ink/10" />
        {label}
        <span class="h-px flex-1 bg-ink/10" />
      </div>
    );
  }
  return <hr role="separator" class="my-1 border-0 border-t border-ink/10" />;
}

/** A keyboard cap. */
export function Kbd({ children }: { children: ComponentChildren }) {
  return (
    <kbd class="inline-flex min-w-4 items-center justify-center rounded border border-ink/20 bg-canvas px-1 py-px font-mono text-[10px] text-ink/60">
      {children}
    </kbd>
  );
}

export interface CopyButtonProps {
  text: string;
  label?: string;
}

/** Copy a string to the clipboard, then say so briefly. */
export function CopyButton({ text, label = 'Copy' }: CopyButtonProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<number | null>(null);

  // The "Copied" confirmation is a timer; an unmounted button must not keep it.
  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);

  const flash = (next: 'copied' | 'failed') => {
    setState(next);
    clearTimeout(timer.current ?? undefined);
    timer.current = window.setTimeout(() => setState('idle'), 1500);
  };

  return (
    <Button
      size="xs"
      onClick={() => {
        void (async () => {
          try {
            const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
            // A permission denial rejects; without this catch the button did
            // nothing and the rejection surfaced as an unhandled console error.
            if (!clipboard) throw new Error('Clipboard unavailable');
            await clipboard.writeText(text);
            flash('copied');
          } catch {
            flash('failed');
          }
        })();
      }}
    >
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}
    </Button>
  );
}

const FILE_GLYPH: ReadonlyArray<{ extensions: readonly string[]; glyph: string }> = [
  { extensions: ['ts', 'tsx'], glyph: 'TS' },
  { extensions: ['js', 'jsx', 'mjs', 'cjs'], glyph: 'JS' },
  { extensions: ['json'], glyph: '{}' },
  { extensions: ['md', 'mdx'], glyph: 'M↓' },
  { extensions: ['css', 'scss', 'less'], glyph: '#' },
  { extensions: ['html', 'htm'], glyph: '<>' },
  { extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'], glyph: '▧' },
  { extensions: ['sh', 'bash', 'zsh', 'fish'], glyph: '$' },
];

export interface FileIconProps {
  path: string;
}

/** A small extension mark; the shape carries the kind, not an icon font. */
export function FileIcon({ path }: FileIconProps) {
  const name = path.split('/').pop() ?? path;
  const extension = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
  const glyph = FILE_GLYPH.find((entry) => entry.extensions.includes(extension))?.glyph ?? '·';
  return (
    <span
      aria-hidden="true"
      class="inline-flex h-4 w-4 flex-none items-center justify-center rounded-sm bg-ink/5 font-mono text-[10px] text-ink/55"
    >
      {glyph}
    </span>
  );
}
