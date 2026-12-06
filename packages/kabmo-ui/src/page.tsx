/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** Page chrome: a title band, a footer, a toolbar row and the two link actions. */

import type { ComponentChildren } from 'preact';

export interface LinkButtonProps {
  children: ComponentChildren;
  onClick: () => void;
  disabled?: boolean;
}

/** A button that reads as a link. */
export function LinkButton({ children, onClick, disabled }: LinkButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      class="cursor-pointer text-xs text-ink/60 underline underline-offset-2 hover:text-ink disabled:cursor-default disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export interface BackButtonProps {
  onClick: () => void;
  label?: string;
}

/** The one "go up a level" control. */
export function BackButton({ onClick, label = 'Back' }: BackButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
    >
      <span aria-hidden="true">←</span>
      {label}
    </button>
  );
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ComponentChildren;
  breadcrumb?: ComponentChildren;
}

/** The title band of a page inside a panel. */
export function PageHeader({ title, description, actions, breadcrumb }: PageHeaderProps) {
  return (
    <header class="flex flex-col gap-1 border-b border-ink/10 px-3 py-2.5">
      {breadcrumb}
      <div class="flex min-w-0 items-center gap-2">
        <div class="flex min-w-0 flex-col gap-0.5">
          <h2 class="truncate text-sm font-semibold text-ink">{title}</h2>
          {description ? <p class="truncate text-[11px] text-ink/55">{description}</p> : null}
        </div>
        {actions ? <div class="ml-auto flex flex-shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
    </header>
  );
}

export interface PageFooterProps {
  children: ComponentChildren;
}

/** The fixed strip at the bottom of a page. */
export function PageFooter({ children }: PageFooterProps) {
  return (
    <footer class="flex flex-none items-center gap-2 border-t border-ink/10 px-3 py-2 text-[10px] text-ink/45">
      {children}
    </footer>
  );
}

export interface ToolbarGroupProps {
  children: ComponentChildren;
  align?: 'start' | 'end' | 'between';
}

/** A compact group of controls in a toolbar. */
export function ToolbarGroup({ children, align = 'start' }: ToolbarGroupProps) {
  const position = align === 'end' ? 'ml-auto' : align === 'between' ? 'w-full justify-between' : '';
  return <div class={`flex items-center gap-1 ${position}`}>{children}</div>;
}
