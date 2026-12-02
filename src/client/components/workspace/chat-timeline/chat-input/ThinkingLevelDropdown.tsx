import { useCallback, useRef, useState } from 'preact/hooks';
import { Brain, Check, ChevronDown } from 'lucide-preact';
import { AnchoredMenu } from '@/client/components/common/anchored-menu';
import { anchorRectOf, type AnchorRect } from '@/shared/lib/ui/menu-anchor';

interface ThinkingLevelDropdownProps {
  thinkingLevels: string[];
  currentThinking: string;
  onSelect: (level: string) => void;
  /** Too narrow for labels: the brain glyph alone, see `useComposerNarrow`. */
  iconOnly?: boolean;
}

export function ThinkingLevelDropdown({ thinkingLevels, currentThinking, onSelect, iconOnly = false }: ThinkingLevelDropdownProps) {
  const [showThinking, setShowThinking] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useRef(`thinking-listbox-${Math.random().toString(36).slice(2, 9)}`).current;
  const close = useCallback(() => {
    setShowThinking(false);
    setAnchor(null);
  }, []);
  // Portalled for the same measured reason as `AccessDropdown`: this chip sits
  // in the composer's bottom row, whose rightmost controls leave no room for an
  // `absolute left-0` panel on a phone. `placeMenu` clamps it to the viewport.
  const toggle = () => {
    if (showThinking) {
      close();
      return;
    }
    const trigger = triggerRef.current;
    if (!trigger) return;
    setAnchor(anchorRectOf(trigger));
    setShowThinking(true);
  };

  const handleSelect = (level: string) => {
    close();
    onSelect(level);
  };

  return (
    <div>
      <button
        ref={triggerRef}
        onClick={toggle}
        disabled={thinkingLevels.length === 0}
        aria-label={`Thinking level: ${currentThinking}`}
        aria-haspopup="listbox"
        aria-expanded={showThinking}
        aria-controls={showThinking ? listboxId : undefined}
        className="tap-chip flex items-center space-x-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-ink/5 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        title={thinkingLevels.length === 0 ? 'This model exposes no thinking levels' : `Thinking Level: ${currentThinking}`}
      >
        <Brain size={12} className="text-ink/60" />
        {!iconOnly && <span className="whitespace-nowrap">{currentThinking}</span>}
        <ChevronDown size={11} className={`flex-shrink-0 text-ink/40 transition-transform ${showThinking ? 'rotate-180' : ''}`} />
      </button>
      <AnchoredMenu
        anchor={showThinking && thinkingLevels.length > 0 ? anchor : null}
        id={listboxId}
        role="listbox"
        ariaLabel="Thinking level"
        className="w-40 max-w-[calc(100vw-1rem)] bg-paper border border-ink/20 rounded-md shadow-lg py-1 text-xs"
        onClose={close}
      >
        <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider text-ink/40 font-semibold border-b border-ink/5 mb-1">Thinking Level</div>
        {thinkingLevels.map(level => (
          <button
            key={level}
            type="button"
            role="option"
            aria-selected={currentThinking === level}
            onClick={() => handleSelect(level)}
            className={`w-full text-left px-3 py-1.5 flex items-center justify-between transition-colors hover:bg-ink/5 ${
              currentThinking === level ? 'bg-ink/10 font-medium text-ink' : 'text-ink/75'
            }`}
          >
            <span>{level}</span>
            {currentThinking === level && <Check size={12} className="text-ink shrink-0" />}
          </button>
        ))}
      </AnchoredMenu>
    </div>
  );
}
