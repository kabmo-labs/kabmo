/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The ACP agent's own session-mode selector.
 *
 * ACP exposes modes as a `mode`-category config option (the older `modes` list
 * is normalized into the same shape server-side). Kabmo's Plan toggle only
 * names one value; an agent that offers `ask`/`code`/`architect` needs the whole
 * list. The control is hidden when there is nothing to choose — null for omp,
 * or a one-value ladder — and `ModeToggles` then keeps the Plan button.
 *
 * The popover mirrors `AccessDropdown`: a chip, a list, a check on the current
 * value, and dismissal on outside press. It is PORTALLED for the same reason:
 * the chip lives in the composer's attachment row, and an `absolute left-0`
 * panel ran past a phone's right edge (measured at 320px: 346px).
 */

import { useCallback, useRef, useState } from 'preact/hooks';
import { Check, ChevronDown } from 'lucide-preact';
import { AnchoredMenu } from '@/client/components/common/anchored-menu';
import { anchorRectOf, type AnchorRect } from '@/shared/lib/ui/menu-anchor';
import type { SessionModeState } from '@kabmo-labs/kabmo-harness/session-modes';
import { ComposerModeIcon, composerModeIconKind } from '@/client/components/workspace/chat-timeline/chat-input/mode-icons';

export interface SessionModeDropdownProps {
  mode: SessionModeState | null;
  /** A mode command is in flight; the chip reads as pending, not dead. */
  pending: boolean;
  onSelect: (value: string) => void;
  /** Too narrow for labels: the layers glyph alone (see `useComposerNarrow`). */
  iconOnly?: boolean;
}

export function SessionModeDropdown({ mode, pending, onSelect, iconOnly = false }: SessionModeDropdownProps) {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    setAnchor(null);
  }, []);

  if (!mode || mode.values.length < 2) return null;
  const current = mode.values.find((choice) => choice.value === mode.currentValue);
  // A chat that has not spawned yet has no live selector to ask: the probe names
  // the ladder but not always which value is current, and an empty label read as
  // a broken chip beside a working list.
  const label = current?.name ?? (mode.currentValue || 'Mode');
  // Plan and Build rows are permission-shaped even on a workflow ladder; every
  // other value keeps the layers glyph so this chip cannot be mistaken for the
  // Access Control beside it.
  const triggerKind = composerModeIconKind(
    current ? { value: current.value, name: current.name } : { value: mode.currentValue },
    'session',
  );

  const toggle = () => {
    if (open) {
      close();
      return;
    }
    const trigger = triggerRef.current;
    if (!trigger) return;
    setAnchor(anchorRectOf(trigger));
    setOpen(true);
  };

  return (
    <div>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Session mode: ${label}`}
        title={`Session mode: ${label}`}
        className="tap-chip flex items-center space-x-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-ink/5 hover:text-ink disabled:cursor-wait disabled:opacity-60"
      >
        <ComposerModeIcon kind={triggerKind} size={12} />
        {!iconOnly && <span className="max-w-[9rem] truncate">{label}</span>}
        <ChevronDown size={11} className={`flex-shrink-0 text-ink/40 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnchoredMenu
        anchor={open ? anchor : null}
        role="listbox"
        ariaLabel="Session mode"
        className="w-44 max-w-[calc(100vw-1rem)] bg-paper border border-ink/20 rounded-md shadow-lg py-1 text-xs"
        onClose={close}
      >
        <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider text-ink/40 font-semibold border-b border-ink/5 mb-1">
          Session Mode
        </div>
        {mode.values.map((choice) => (
          <button
            key={choice.value}
            type="button"
            role="option"
            aria-selected={choice.value === mode.currentValue}
            onClick={() => {
              close();
              onSelect(choice.value);
            }}
            className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 transition-colors hover:bg-ink/5 ${
              choice.value === mode.currentValue ? 'bg-ink/10 font-medium text-ink' : 'text-ink/75'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <ComposerModeIcon kind={composerModeIconKind(choice, 'session')} size={12} />
              <span className="truncate">{choice.name}</span>
            </span>
            {choice.value === mode.currentValue && <Check size={12} className="text-ink shrink-0" />}
          </button>
        ))}
      </AnchoredMenu>
    </div>
  );
}
