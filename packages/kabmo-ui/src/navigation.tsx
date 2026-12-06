/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The navigation kit: tabs, lists, breadcrumbs, paging and a tree.
 *
 * Every one keeps the same selected/current semantics (`aria-selected`,
 * `aria-current`) and the same frame, so a plugin's navigation cannot look like
 * a different product from the host's.
 */

import type { ComponentChildren } from 'preact';
import { createContext } from 'preact';
import { useContext, useId } from 'preact/hooks';

interface TabsContextValue {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  /** The id prefix that ties each tab to its panel. */
  idBase: string;
}

const TabsContext = createContext<TabsContextValue | null>(null);

export interface TabsProps {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  children: ComponentChildren;
}

/** A tab group's state, shared by its list and panels. */
export function Tabs({ value, onChange, ariaLabel, children }: TabsProps) {
  const idBase = useId();
  return (
    <TabsContext.Provider value={{ value, onChange, ariaLabel, idBase }}>
      <div class="flex min-h-0 flex-col gap-2">{children}</div>
    </TabsContext.Provider>
  );
}

export interface TabItem {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface TabListProps {
  items: readonly TabItem[];
  ariaLabel?: string;
}

/** The row of tab buttons inside a `Tabs` group. */
export function TabList({ items, ariaLabel }: TabListProps) {
  const tabs = useContext(TabsContext);
  if (!tabs) return null;
  return (
    <div role="tablist" aria-label={ariaLabel ?? tabs.ariaLabel} class="flex flex-none items-center gap-0.5 border-b border-ink/10">
      {items.map((item) => (
        <button
          key={item.value}
          id={`${tabs.idBase}-tab-${item.value}`}
          type="button"
          role="tab"
          aria-selected={tabs.value === item.value}
          aria-controls={`${tabs.idBase}-panel-${item.value}`}
          disabled={item.disabled}
          onClick={() => tabs.onChange(item.value)}
          class={`cursor-pointer border-b-2 px-2.5 py-1.5 text-xs transition-colors disabled:cursor-default disabled:opacity-40 ${
            tabs.value === item.value
              ? 'border-ink font-medium text-ink'
              : 'border-transparent text-ink/55 hover:text-ink'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export interface TabPanelProps {
  value: string;
  children: ComponentChildren;
}

/** The body of the selected tab. */
export function TabPanel({ value, children }: TabPanelProps) {
  const tabs = useContext(TabsContext);
  if (!tabs || tabs.value !== value) return null;
  return (
    <div
      id={`${tabs.idBase}-panel-${value}`}
      role="tabpanel"
      aria-labelledby={`${tabs.idBase}-tab-${value}`}
      class="min-h-0 flex-1"
    >
      {children}
    </div>
  );
}

export interface NavItemProps {
  active?: boolean;
  onClick?: () => void;
  children: ComponentChildren;
  /** A second label shown below the `@[520px]` container breakpoint. */
  shortLabel?: string;
  /** An explicit accessible name when the labels are split or abbreviated. */
  ariaLabel?: string;
  /** A tooltip; `NavList` defaults it to the item's label. */
  title?: string;
  icon?: ComponentChildren;
  hint?: ComponentChildren;
  disabled?: boolean;
  horizontal?: boolean;
}

/** One row in a navigation list. */
export function NavItem({
  active = false,
  onClick,
  children,
  shortLabel,
  ariaLabel,
  title,
  icon,
  hint,
  disabled,
  horizontal = false,
}: NavItemProps) {
  // Both responsive labels are hidden from the accessibility tree so a screen
  // reader does not hear "IssuesIssues"; without an explicit name the long
  // label is the fallback, or the button would have no name at all.
  const accessibleName = ariaLabel ?? (typeof children === 'string' ? children : undefined);
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      aria-label={accessibleName}
      title={title}
      disabled={disabled}
      onClick={onClick}
      class={`flex items-center gap-1.5 rounded px-2 py-1.5 text-left text-xs transition-colors disabled:cursor-default disabled:opacity-40 ${
        horizontal ? 'flex-shrink-0 whitespace-nowrap @[520px]:w-full @[520px]:whitespace-normal' : 'w-full'
      } ${active ? 'bg-ink/8 font-medium text-ink' : 'text-ink/70 hover:bg-ink/5 hover:text-ink'}`}
    >
      {icon ? <span class="flex-none">{icon}</span> : null}
      <span class="min-w-0 flex-1 truncate">
        {shortLabel ? (
          <>
            <span aria-hidden="true" class="hidden @[520px]:inline">
              {children}
            </span>
            <span aria-hidden="true" class="@[520px]:hidden">
              {shortLabel}
            </span>
          </>
        ) : (
          children
        )}
      </span>
      {hint ? <span class="flex-none font-mono text-[10px] text-ink/45">{hint}</span> : null}
    </button>
  );
}

export interface NavListItem {
  value: string;
  label: string;
  shortLabel?: string;
  ariaLabel?: string;
  title?: string;
  icon?: ComponentChildren;
  hint?: ComponentChildren;
  disabled?: boolean;
}

export interface NavListProps {
  items: readonly NavListItem[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  /** `responsive` is a horizontal strip until the container is 520px wide. */
  orientation?: 'vertical' | 'responsive';
  className?: string;
}

/** A single-choice list of destinations. */
export function NavList({ items, value, onChange, ariaLabel, orientation = 'vertical', className }: NavListProps) {
  const horizontal = orientation === 'responsive';
  return (
    <nav
      aria-label={ariaLabel}
      class={`flex gap-0.5 ${
        horizontal
          ? 'flex-row overflow-x-auto scrollbar-overlay-container py-0.5 @[520px]:flex-col @[520px]:overflow-x-visible'
          : 'flex-col'
      } ${className ?? ''}`}
    >
      {items.map((item) => (
        <NavItem
          key={item.value}
          active={item.value === value}
          shortLabel={item.shortLabel}
          ariaLabel={item.ariaLabel}
          title={item.title ?? item.label}
          icon={item.icon}
          hint={item.hint}
          disabled={item.disabled}
          horizontal={horizontal}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </NavItem>
      ))}
    </nav>
  );
}

export interface SidebarNavProps extends NavListProps {
  title: string;
}

/** A titled navigation column. */
export function SidebarNav({ title, ...props }: SidebarNavProps) {
  return (
    <aside class="flex min-h-0 w-full flex-col gap-1 border-r border-ink/10 bg-canvas/40 p-2">
      <p class="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink/40">{title}</p>
      <NavList {...props} />
    </aside>
  );
}

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

/** The trail to the current page; the last item is the current one. */
export function Breadcrumb({ items, ariaLabel = 'Breadcrumb' }: { items: readonly BreadcrumbItem[]; ariaLabel?: string }) {
  return (
    <nav aria-label={ariaLabel} class="flex min-w-0 items-center gap-1 text-[11px]">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} class="flex min-w-0 items-center gap-1">
          {index > 0 ? <span class="text-ink/25" aria-hidden="true">/</span> : null}
          {index === items.length - 1 || !item.onClick ? (
            <span aria-current={index === items.length - 1 ? 'page' : undefined} class="truncate text-ink/70">
              {item.label}
            </span>
          ) : (
            <button type="button" onClick={item.onClick} class="truncate cursor-pointer text-ink/50 hover:text-ink">
              {item.label}
            </button>
          )}
        </span>
      ))}
    </nav>
  );
}

export interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  ariaLabel?: string;
}

/** First/last plus a window around the current page. */
export function Pagination({ page, totalPages, onChange, ariaLabel = 'Pagination' }: PaginationProps) {
  const last = Math.max(1, totalPages);
  const pages = new Set<number>([1, last, page - 1, page, page + 1]);
  const shown = [...pages].filter((entry) => entry >= 1 && entry <= last).sort((a, b) => a - b);

  return (
    <nav aria-label={ariaLabel} class="flex items-center gap-0.5">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        class="rounded px-1.5 py-0.5 text-[11px] text-ink/60 hover:bg-ink/5 disabled:cursor-default disabled:opacity-40"
      >
        ‹
      </button>
      {shown.map((entry, index) => (
        <span key={entry} class="flex items-center gap-0.5">
          {index > 0 && entry - shown[index - 1] > 1 ? <span class="px-0.5 text-ink/30">…</span> : null}
          <button
            type="button"
            aria-current={entry === page ? 'page' : undefined}
            onClick={() => onChange(entry)}
            class={`min-w-6 rounded px-1 py-0.5 text-[11px] ${
              entry === page ? 'bg-ink/10 font-medium text-ink' : 'text-ink/60 hover:bg-ink/5'
            }`}
          >
            {entry}
          </button>
        </span>
      ))}
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= last}
        onClick={() => onChange(page + 1)}
        class="rounded px-1.5 py-0.5 text-[11px] text-ink/60 hover:bg-ink/5 disabled:cursor-default disabled:opacity-40"
      >
        ›
      </button>
    </nav>
  );
}
