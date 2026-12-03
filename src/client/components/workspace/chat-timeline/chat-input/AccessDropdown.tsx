import { useCallback, useRef, useState } from 'preact/hooks';
import { Check, ChevronDown } from 'lucide-preact';
import { AnchoredMenu } from '@/client/components/common/anchored-menu';
import { anchorRectOf, type AnchorRect } from '@/shared/lib/ui/menu-anchor';
import type { ApprovalMode } from '@kabmo-labs/kabmo-omp/access-mode';
import { APPROVAL_MODES } from '@kabmo-labs/kabmo-omp/access-mode';
import type { SessionModeState } from '@kabmo-labs/kabmo-harness/session-modes';
import { accessLevelCopy } from '@/client/components/workspace/chat-timeline/chat-input/access-levels';
import { ComposerModeIcon, composerModeIconKind } from '@/client/components/workspace/chat-timeline/chat-input/mode-icons';

export interface AccessDropdownProps {
  value: ApprovalMode;
  onSelect: (mode: ApprovalMode) => void;
  /**
   * The harness this composer runs (or will run). The tier means something
   * narrower on an ACP agent — it answers the approvals the agent raises
   * instead of gating the tools itself — so the copy follows the harness.
   */
  harness?: string;
  /**
   * The composer is too narrow for labels (see `useComposerNarrow`), so the
   * chip keeps its lock glyph and drops its words. A flag rather than a
   * container query: the same verdict decides which ROW hosts Plan/Goal, and a
   * second mechanism for one fact is how the chip and its neighbour disagreed.
   */
  iconOnly?: boolean;
  /**
   * The agent's own permission ladder, when it has one (`claude`'s Manual /
   * Accept edits / Bypass permissions, codex's sandbox modes, …). Those values
   * ARE access policies, so this control owns them: the composer must not draw
   * Kabmo's three tiers beside them, and must not draw a second Session Mode
   * chip for the same list. Selecting a row sends `set_mode` to the agent.
   */
  ladder?: SessionModeState | null;
  onSelectLadder?: (value: string) => void;
}

export function AccessDropdown({ value, onSelect, harness, iconOnly = false, ladder, onSelectLadder }: AccessDropdownProps) {
  const [showAccess, setShowAccess] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useRef(`access-listbox-${Math.random().toString(36).slice(2, 9)}`).current;
  const close = useCallback(() => {
    setShowAccess(false);
    setAnchor(null);
  }, []);
  // The chip is the RIGHT-most of the toolbar cluster on a phone, so a panel
  // hung from its `left-0` ran past the window edge and was clipped by the app
  // shell (measured at 320px: panel right 346). `AnchoredMenu` places it from
  // the trigger's rect and clamps it inside the viewport, so the panel is
  // readable at every width and contributes nothing to the row's layout.
  const toggle = () => {
    if (showAccess) {
      close();
      return;
    }
    const trigger = triggerRef.current;
    if (!trigger) return;
    setAnchor(anchorRectOf(trigger));
    setShowAccess(true);
  };
  const copy = accessLevelCopy(harness);
  // A ladder with no values (or no handler) is not a control: fall back to the
  // tiers rather than draw an empty list.
  const activeLadder = ladder && onSelectLadder && ladder.values.length > 0 ? ladder : null;
  const currentLadder = activeLadder?.values.find((choice) => choice.value === activeLadder.currentValue);
  const label = activeLadder
    ? currentLadder?.name ?? (activeLadder.currentValue || 'Access')
    : copy.labels[value];
  // The narrow chip shows this glyph ALONE, so it follows the CURRENT row —
  // a static lock made every access level look identical once the label was
  // dropped (see `useComposerNarrow`).
  const triggerKind = composerModeIconKind(
    activeLadder
      ? { value: activeLadder.currentValue, ...(currentLadder?.name ? { name: currentLadder.name } : {}) }
      : { value, name: copy.labels[value] },
  );

  // Selection is owned by ChatInput; this dropdown only reports user choices.
  const handleSelect = (mode: ApprovalMode) => {
    onSelect(mode);
    close();
  };

  return (
    <div>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-label={`Access control: ${label}`}
        aria-haspopup="listbox"
        aria-expanded={showAccess}
        aria-controls={showAccess ? listboxId : undefined}
        className="tap-chip flex items-center space-x-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-ink/5 hover:text-ink"
      >
        <ComposerModeIcon kind={triggerKind} size={12} />
        {/* The label is dropped whole below the composer's label width — never
            clipped to a letter and never allowed to wrap: `whitespace-nowrap`
            is what kept `Always ask` off two lines, and the flag is what keeps
            the row from being squeezed into overlap. */}
        {!iconOnly && <span className="whitespace-nowrap">{label}</span>}
        <ChevronDown size={11} className={`flex-shrink-0 text-ink/40 transition-transform ${showAccess ? 'rotate-180' : ''}`} />
      </button>
      <AnchoredMenu
        anchor={showAccess ? anchor : null}
        id={listboxId}
        role="listbox"
        ariaLabel="Access control"
        className={`${copy.note || activeLadder ? 'w-56' : 'w-40'} max-w-[calc(100vw-1rem)] bg-paper border border-ink/20 rounded-md shadow-lg py-1 text-xs`}
        onClose={close}
      >
        <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider text-ink/40 font-semibold border-b border-ink/5 mb-1">Access Control</div>
        {activeLadder
          ? activeLadder.values.map((choice) => (
              <button
                key={choice.value}
                type="button"
                role="option"
                aria-selected={choice.value === activeLadder.currentValue}
                onClick={() => {
                  onSelectLadder?.(choice.value);
                  close();
                }}
                title={choice.name}
                className={`w-full text-left px-3 py-1.5 flex items-center justify-between transition-colors hover:bg-ink/5 ${
                  choice.value === activeLadder.currentValue ? 'bg-ink/10 font-medium text-ink' : 'text-ink/75'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <ComposerModeIcon kind={composerModeIconKind(choice)} size={12} />
                  <span className="truncate">{choice.name}</span>
                </span>
                {choice.value === activeLadder.currentValue && <Check size={12} className="text-ink shrink-0" />}
              </button>
            ))
          : APPROVAL_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                role="option"
                aria-selected={value === mode}
                onClick={() => handleSelect(mode)}
                title={copy.descriptions[mode]}
                className={`w-full text-left px-3 py-1.5 flex items-center justify-between transition-colors hover:bg-ink/5 ${
                  value === mode ? 'bg-ink/10 font-medium text-ink' : 'text-ink/75'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <ComposerModeIcon kind={composerModeIconKind({ value: mode, name: copy.labels[mode] })} size={12} />
                  <span className="truncate">{copy.labels[mode]}</span>
                </span>
                {value === mode && <Check size={12} className="text-ink shrink-0" />}
              </button>
            ))}
        {activeLadder ? (
          <p className="px-3 pt-1.5 pb-1 text-[10px] leading-snug text-ink/45 border-t border-ink/10 mt-1">
            This agent’s own access modes; the pick applies to the session.
          </p>
        ) : copy.note && (
          <p className="px-3 pt-1.5 pb-1 text-[10px] leading-snug text-ink/45 border-t border-ink/10 mt-1">
            {copy.note}
          </p>
        )}
      </AnchoredMenu>
    </div>
  );
}
