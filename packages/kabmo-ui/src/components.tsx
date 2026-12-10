/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The panel UI kit.
 *
 * These are ordinary host components, not a sandboxed mini-app's widgets: a
 * plugin renders inside Kabmo's own tree, so the kit uses Kabmo's
 * theme variables and Tailwind utilities directly and looks native in every
 * palette with no CSS bridge.
 *
 * The kit exists so a plugin does not re-invent the same six shapes — a titled
 * panel, a label/value row, a text field, a button, an empty state, a note —
 * and so those shapes stay consistent across plugins the way they are within
 * Kabmo itself.
 *
 * Every component takes its colours from the theme variables (`bg-paper`,
 * `text-ink`, `border-ink/10`), never a literal, which is what keeps a plugin
 * legible in the light and dark palettes without knowing they exist.
 */

import type { ComponentChildren } from 'preact';
import { uiKitServices } from './services';
export { Button, HeaderButton, IconButton, RefreshButton } from './buttons';
export { ColumnHeader, ListRow, Section, Segmented, Sheet } from './surfaces';
export { NumberInput, RadioGroup, SearchInput, Slider, Switch, TextField, Toggle } from './inputs';
export { Banner, Callout, HoverCard, Popover, Tooltip } from './overlays';
export { AnchorNav, MenuBar, TreeView } from './navigation-extra';
export { CodeBlock, DescriptionList, DiffView, KeyValueList, Meter, ProgressBar, Sparkline, Stat, Timeline, TimelineItem } from './data-display';
export { BackButton, LinkButton, PageFooter, PageHeader, ToolbarGroup } from './page';
export { CopyButton, Divider, FileIcon, Grid, Kbd, ResizablePanel, ScrollArea, SplitPane, Stack, StickyHeader } from './layout';
export { Alert, EmptySearch, Image, InlineError, LoadingOverlay, ProgressToast, ResultState, RetryButton, StatusBadge, StatusDot } from './feedback';
export { Avatar, AvatarGroup, Badge, Card, CardBody, CardFooter, CardHeader, Chip, Skeleton, Spinner } from './display';
export { DataTable, Table, TableCell, TableRow } from './table';
export { Breadcrumb, NavItem, NavList, Pagination, SidebarNav, TabList, TabPanel, Tabs } from './navigation';
export { CommandMenu, CommandPalette, ConfirmDialog, DialogActions, Popconfirm } from './commands';
export { BottomSheet, Coachmark, Lightbox, NotificationCenter, ToastAction } from './misc-overlays';
export { ActionMenu, AlertDialog, ContextMenu, Drawer, DropdownMenu, type MenuItem } from './menus';
export { Combobox, TagsInput } from './inputs-advanced';
export { ColorPicker, DatePicker, FieldError, FieldHint, FileInput, FormActions, FormField, InputGroup, Stepper, TimePicker } from './forms';
export { Checkbox, Dialog, Picker, toast } from './primitives';

interface PanelHeaderProps {
  title: string;
  /** The panel's mark, drawn before its name. */
  icon?: ComponentChildren;
  /** A count or short fact beside the name. */
  meta?: ComponentChildren;
  /** The controls that act on the whole view. */
  actions?: ComponentChildren;
  /**
   * Rows below the title — a scope picker, a filter bar.
   *
   * They stay when `show` is false, because the phone's drawer hides the NAME
   * row (its tab strip already names the view) but still needs the controls.
   */
  children?: ComponentChildren;
  /** False in the phone's drawer, which draws its own tab strip above the view. */
  show?: boolean;
}

/**
 * A panel's title row.
 *
 * This is the ONE convention every view uses: `h-10`, `px-3`, an uppercase
 * tracked name, actions on the trailing edge, and any toolbar rows below it.
 * Each plugin that hand-rolled its own header drifted in exactly these numbers
 * (`h-9`/`h-10`/`h-11`, `px-2`/`px-2.5`/`px-3`, uppercase or not), which is
 * why the layout read as several products.
 */
export function PanelHeader({ title, icon, meta, actions, children, show = true }: PanelHeaderProps) {
  return (
    <header class="flex flex-shrink-0 flex-col border-b border-ink/10 bg-paper select-none">
      {show && (
        <div class="flex h-10 items-center justify-between gap-2 px-3">
          <div class="flex min-w-0 items-center gap-1.5">
            {icon}
            <span class="truncate text-xs font-semibold uppercase tracking-wider text-ink">{title}</span>
            {meta}
          </div>
          {actions ? <div class="flex flex-shrink-0 items-center gap-0.5">{actions}</div> : null}
        </div>
      )}
      {children}
    </header>
  );
}

interface PanelProps {
  title: string;
  children: ComponentChildren;
}

/** A panel's outer chrome: a title bar over a scrolling body. */
export function Panel({ title, children }: PanelProps) {
  return (
    <div class="flex flex-col h-full w-full bg-paper text-ink">
      <PanelHeader title={title} />
      <PanelBody>{children}</PanelBody>
    </div>
  );
}

interface PanelBodyProps {
  children: ComponentChildren;
}

/**
 * A titleless panel body.
 *
 * The pair to `PanelHeader` for a panel whose title the HOST draws
 * (`chrome: 'host'`): the component returns this instead of `Panel`, so the
 * header exists once rather than twice. It is the same scroll container `Panel`
 * uses.
 */
export function PanelBody({ children }: PanelBodyProps) {
  return <div class="h-full min-h-0 w-full overflow-auto p-3">{children}</div>;
}

interface PanelToolbarProps {
  children: ComponentChildren;
  /** Wrap the controls instead of a single row — a narrow panel's filter bar. */
  wrap?: boolean;
}

/**
 * A row of controls below the title bar.
 *
 * The same 40px row as `PanelHeader` (`min-h-10`, not a content-sized strip):
 * a toolbar is a chrome row, and a plugin's scope picker has to sit on the same
 * line as the host's own. `wrap` may grow the row instead of clipping a filter
 * bar, which is why the height is a floor rather than `h-10`.
 */
export function PanelToolbar({ children, wrap = false }: PanelToolbarProps) {
  return (
    <div
      class={`flex min-h-10 flex-shrink-0 items-center gap-1.5 border-b border-ink/10 px-3 select-none ${
        wrap ? 'flex-wrap' : ''
      }`}
    >
      {children}
    </div>
  );
}

interface FieldProps {
  label: string;
  value: string;
  hint?: string;
}

/** One labelled fact. The label is a micro-header, the value is machine text. */
export function Field({ label, value, hint }: FieldProps) {
  return (
    <div class="flex flex-col gap-0.5">
      <span class="text-[10px] uppercase font-mono text-ink/40">{label}</span>
      <span class="text-xs font-mono text-ink break-all">{value}</span>
      {hint ? <span class="text-[11px] text-ink/50">{hint}</span> : null}
    </div>
  );
}

/** A stack of `Field`s. */
export function FieldList({ children }: { children: ComponentChildren }) {
  return <div class="flex flex-col gap-3">{children}</div>;
}

interface TextAreaFieldProps {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  hint?: string;
  onInput: (value: string) => void;
}

/**
 * A labelled textarea.
 *
 * Controlled through `onInput` rather than owning its own state, so the caller
 * decides what a keystroke means — the session-persisting hook debounces the
 * write, while a purely local field can keep the value in the caller.
 */
export function TextAreaField({ id, label, value, placeholder, hint, onInput }: TextAreaFieldProps) {
  return (
    <div class="flex flex-col gap-1">
      <label for={id} class="text-[10px] uppercase font-mono text-ink/40">
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        placeholder={placeholder}
        onInput={(event) => onInput((event.currentTarget as HTMLTextAreaElement).value)}
        class="w-full min-h-20 resize-y bg-canvas border border-ink/15 rounded px-2.5 py-1.5 text-xs font-mono text-ink placeholder-ink/35 focus:outline-none focus:border-ink/40"
      />
      {hint ? <span class="text-[11px] text-ink/50">{hint}</span> : null}
    </div>
  );
}

/** Centred placeholder for a panel with nothing to show. */
export function Empty({ children }: { children: ComponentChildren }) {
  return (
    <div class="h-full flex items-center justify-center px-6 text-center">
      <p class="text-xs text-ink/45 font-mono">{children}</p>
    </div>
  );
}

/** A message. `error` is the only chroma a panel should use. */
export function Note({ children, tone = 'default' }: { children: ComponentChildren; tone?: 'default' | 'error' }) {
  const colour = tone === 'error' ? 'text-error-text' : 'text-ink/60';
  return <p class={`text-[11px] ${colour}`}>{children}</p>;
}

interface MarkdownProps {
  content: string;
  className?: string;
}

/**
 * Render markdown through Kabmo's own pipeline.
 *
 * The pipeline itself is not in this package: it is Kabmo's marked /
 * KaTeX / mermaid / Shiki chain plus its file-opening and clipboard hooks, and
 * bundling it here would make every plugin carry a second copy of a large tree.
 * The host injects the component (`UiKitServices.markdown`), so a wiki page or
 * a plan reads exactly like the chat timeline without the kit owning any of it.
 *
 * A host that injects nothing renders the source as plain text rather than
 * failing: a panel showing raw markdown is degraded, not broken.
 */
export function Markdown({ content, className }: MarkdownProps) {
  const Renderer = uiKitServices()?.markdown?.() ?? null;
  if (!Renderer) return <pre class={`text-xs font-mono whitespace-pre-wrap ${className ?? ''}`}>{content}</pre>;
  return <Renderer content={content} className={className} />;
}
