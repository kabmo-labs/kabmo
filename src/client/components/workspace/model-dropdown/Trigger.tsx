import { ChevronDown, Sparkles } from 'lucide-preact';
import type { AIModelOption } from '@/shared/types';
import { ProviderIconPlate, type ProviderMarkSource } from '@/client/components/common/provider-icon/Plate';
import { HarnessGlyph, HARNESS_GLYPH_SIZE } from '@/client/components/common/harness-glyph';

interface ModelDropdownTriggerProps {
  selectedModel?: AIModelOption;
  mark: ProviderMarkSource | null;
  harness: string;
  /**
   * Thinking level in force. The picker is the ONE control for model + level, so
   * the level rides the label instead of a second dropdown beside it.
   */
  thinkingLevel?: string;
  /** The model's ladder. Empty means the model exposes no level to draw. */
  thinkingLevels?: string[];
  onClick: () => void;
}

/**
 * The composer's model trigger.
 *
 * Provider and model are two labels with a separator between them. The PROVIDER
 * never truncates: `kenari` and `kenari-jatis` are two accounts, and an ellipsis
 * made them render identically. The MODEL takes the slack, because it is the
 * part the reader is choosing and the only part whose identity survives a cut.
 *
 * The thinking level trails the pair as a small badge: it is the same control's
 * second dimension, not a separate picker.
 */
export function ModelDropdownTrigger({
  selectedModel,
  mark,
  harness,
  thinkingLevel,
  thinkingLevels,
  onClick,
}: ModelDropdownTriggerProps) {
  const showThinking = Boolean(thinkingLevel) && (thinkingLevels?.length ?? 0) > 0;
  const title = selectedModel
    ? `${selectedModel.provider} • ${selectedModel.name}${showThinking ? ` • ${thinkingLevel}` : ''}`
    : 'Select a model';

  return (
    <button
      type="button"
      onClick={onClick}
      className="tap-chip flex items-center space-x-1.5 hover:bg-ink/5 px-2 py-1 rounded transition-colors text-xs text-muted font-medium cursor-pointer min-w-0 max-w-full"
      title={title}
    >
      {selectedModel ? (
        <>
          {/* Harness MARK, then the provider plate: the same two-mark order
              the rows use, so the trigger and the list cannot describe two
              different things. `decorative` for the same measured reason as
              the tabs: a nested `title` is the one the browser shows, so this
              component's "Session runs on omp" replaced the trigger's own
              `provider • model`. */}
          <HarnessGlyph harness={harness} size={HARNESS_GLYPH_SIZE.compact} decorative />
          {selectedModel.isCmdAgent ? (
            <span className="inline-flex items-center justify-center w-[16px] h-[16px] rounded-[4px] border border-ink/20 bg-ink/5 text-ink/70 flex-shrink-0 font-mono text-[10px] font-bold">
              ⌘
            </span>
          ) : (
            <ProviderIconPlate provider={mark ?? {}} size={16} />
          )}
          {/* Provider, model and level are one dot-separated label. The pair
              shares the label's spare width 2:3, so the MODEL is always the
              wider, readable half; both may ellipsize, the LEVEL never does
              (`shrink-0`, `whitespace-nowrap`) because it is the choice the
              trigger has to report even in the narrowest composer. The ratio is
              inline: it is a share of the LABEL's own space, not a spacing
              token, and `flex-basis: 0` is what makes the weights decide. */}
          <span className="flex items-baseline gap-1 min-w-0">
            <span className="min-w-0 truncate text-muted font-normal" style={{ flex: '2 1 0%' }}>{selectedModel.provider}</span>
            <span className="text-ink/50 shrink-0">•</span>
            <span className="min-w-0 truncate" style={{ flex: '3 1 0%' }}>{selectedModel.name}</span>
            {showThinking && (
              <>
                <span className="text-ink/50 shrink-0">•</span>
                <span className="shrink-0 whitespace-nowrap text-ink/55">{thinkingLevel}</span>
              </>
            )}
          </span>
        </>
      ) : (
        /* No selection yet: the list is still loading or the registry came
           back empty. Show a pulse placeholder rather than a made-up model. */
        <>
          <span className="text-ink/60 flex-shrink-0">
            <Sparkles size={12} className="text-ink/60" />
          </span>
          <span className="h-3 w-28 rounded animate-pulse bg-ink/10" />
        </>
      )}
      <ChevronDown size={12} className="text-ink/40 flex-shrink-0" />
    </button>
  );
}
