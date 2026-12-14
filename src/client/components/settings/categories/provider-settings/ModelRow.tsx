import {
  Eye,
  EyeOff,
  Image as ImageIcon,
  Settings2,
  SlidersHorizontal,
} from 'lucide-preact';
import type { ProviderModel } from '@/shared/types';
import { formatContextWindow } from '@/shared/lib/code/format';
import { formatPrice } from '@kabmo-labs/kabmo-format/number';
import { MODEL_KIND_LABELS, modelKindOf } from '@kabmo-labs/kabmo-provider-contracts/dialect';

interface ModelRowProps {
  model: ProviderModel;
  onToggleModelVisibility: (modelId: string) => void;
  onOpenModelConfig: (model: ProviderModel) => void;
  onOpenModelCapabilities: (model: ProviderModel) => void;
}

const CHIP =
  'whitespace-nowrap text-[11px] font-mono px-2 py-0.5 rounded bg-ink/5 text-ink/70 border border-ink/10';
const ACTION =
  'p-1 rounded text-ink/50 hover:text-ink hover:bg-ink/10 transition-colors cursor-pointer';

/**
 * One model in the provider grid.
 *
 * The name owns its own grid row, the price/context facts sit on the next row,
 * and the action icons get a row of their own. Sharing one horizontal strip let
 * the icon row push the price badge out of view; the facts row wraps instead,
 * while the icon strip can scroll when the card is too narrow.
 */
export function ModelRow({
  model,
  onToggleModelVisibility,
  onOpenModelConfig,
  onOpenModelCapabilities,
}: ModelRowProps) {
  const modelKind = modelKindOf(model.kind);
  const hasPrice = model.priceInput !== undefined || model.priceOutput !== undefined;

  return (
    <div
      className={`min-w-0 rounded-lg px-3 py-2 transition-colors hover:bg-ink/5 group ${
        !model.isVisible ? 'opacity-50' : ''
      }`}
    >
      <div className="grid min-w-0 grid-cols-1 gap-1.5">
        <div className="min-w-0">
          <div className="flex min-w-0 items-start gap-1.5">
            <span
              className={`min-w-0 flex-1 break-words text-xs font-medium ${
                model.isVisible ? 'text-ink' : 'text-ink/60 line-through decoration-ink/40'
              }`}
              title={model.id}
            >
              {model.name}
            </span>
            {modelKind !== 'chat' && (
              <span className="shrink-0 px-1 py-0 rounded border border-ink/15 text-[10px] font-mono uppercase tracking-wide text-ink/55">
                {MODEL_KIND_LABELS[modelKind]}
              </span>
            )}
          </div>
          {model.name !== model.id && (
            <span className="text-[10px] font-mono text-ink/40 truncate block">{model.id}</span>
          )}
        </div>

        {(hasPrice || model.contextWindow) && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {hasPrice && (
              <span
                title={`$${model.priceInput ?? '?'} in / $${model.priceOutput ?? '?'} out per 1M tokens${
                  model.pricingStatus && model.pricingStatus !== 'exact'
                    ? ` (${model.pricingStatus})`
                    : ''
                }`}
                className={CHIP}
              >
                {formatPrice(model.priceInput)} / {formatPrice(model.priceOutput)}
              </span>
            )}

            {model.contextWindow && (
              <span className={CHIP}>{formatContextWindow(model.contextWindow)}</span>
            )}
          </div>
        )}

        {/* Fixed-width columns in one row that pans when the card is too
            narrow — never a wrapping strip that steals the name's width. */}
        <div className="grid min-w-0 auto-cols-max grid-flow-col items-center justify-start gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5">
          <button
            type="button"
            onClick={() => onOpenModelCapabilities(model)}
            title="What this model declares: tools, vision, reasoning"
            aria-label={`Capabilities of ${model.name}`}
            className={ACTION}
          >
            <SlidersHorizontal size={13} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => onOpenModelConfig(model)}
            title="Per-model overrides omp honours (max output, reasoning level)"
            aria-label={`Configure ${model.name}`}
            className={ACTION}
          >
            <Settings2 size={13} strokeWidth={1.8} />
          </button>

          {model.hasVision && (
            <span title="Accepts image input" className="p-1 text-ink/60" aria-label="Accepts image input">
              <ImageIcon size={13} strokeWidth={1.8} />
            </span>
          )}

          <button
            type="button"
            onClick={() => onToggleModelVisibility(model.id)}
            title={model.isVisible ? 'Hide model from chat picker' : 'Show model in chat picker'}
            aria-label={model.isVisible ? `Hide ${model.name}` : `Show ${model.name}`}
            aria-pressed={model.isVisible}
            className={`p-1 rounded transition-colors cursor-pointer ${
              model.isVisible
                ? 'text-ink/60 hover:text-ink hover:bg-ink/10'
                : 'text-ink/30 hover:text-ink/70 hover:bg-ink/10'
            }`}
          >
            {model.isVisible ? (
              <Eye size={14} strokeWidth={1.8} />
            ) : (
              <EyeOff size={14} strokeWidth={1.8} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
