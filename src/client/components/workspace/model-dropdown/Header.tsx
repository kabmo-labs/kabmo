import { Plus, Search, X } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { PICKER_BAND_HEIGHT } from '@/client/components/workspace/model-dropdown/bands';

interface ModelDropdownHeaderProps {
  search: string;
  onSearchChange: (value: string) => void;
  onAddProvider?: () => void;
  /**
   * Trailing controls on the Add new provider row. The full-screen picker puts
   * its close button here when it offers no harness tabs, so the frame never
   * needs a header row of its own.
   *
   * This row is a real row — the action button and this slot are SIBLINGS, not
   * a button nested in a button — so pressing the close control cannot also
   * fire `onAddProvider`.
   */
  actions?: ComponentChildren;
}

export function ModelDropdownHeader({
  search,
  onSearchChange,
  onAddProvider,
  actions,
}: ModelDropdownHeaderProps) {
  return (
    <div className="flex shrink-0 flex-col bg-canvas/40">
      {/* Top Add New Provider row. The trailing slot holds the picker's close
          control when this row is the frame's first band (the picker offers no
          harness strip). */}
      <div className={`flex ${PICKER_BAND_HEIGHT} items-stretch border-b border-ink/5 pr-2`}>
        <button
          type="button"
          onClick={onAddProvider}
          className="flex min-w-0 flex-1 items-center gap-2 pl-2.5 pr-3 text-xs text-ink/70 hover:text-ink hover:bg-ink/5 transition-colors text-left font-medium cursor-pointer"
        >
          {/* The 18px slot is the picker's icon rail: every band's leading mark
              centres in it (the section heading, the row's grip, the thinking
              strip and the search field), so the marks read as one column. */}
          <span className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center">
            <Plus size={14} className="text-ink/60" />
          </span>
          <span>Add new provider</span>
        </button>
        {actions ? <div className="flex flex-none items-center titlebar-no-drag">{actions}</div> : null}
      </div>

      {/* Search Input. */}
      <div className={`flex ${PICKER_BAND_HEIGHT} items-center gap-1 pl-2.5 pr-2 border-b border-ink/10 bg-canvas/60`}>
        <div className="flex min-w-0 flex-1 items-center">
          <span className="mr-2 inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center">
            <Search size={13} className="text-ink/40" />
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.currentTarget.value)}
            placeholder="Search models"
            className="bg-transparent border-none focus:outline-none w-full text-ink placeholder-ink/40 text-xs font-sans"
            autoFocus
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="p-0.5 text-ink/40 hover:text-ink transition-colors cursor-pointer"
              title="Clear search"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
