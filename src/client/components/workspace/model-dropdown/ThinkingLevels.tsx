import { Brain } from 'lucide-preact';
import { PICKER_BAND_HEIGHT } from '@/client/components/workspace/model-dropdown/bands';

interface ModelThinkingLevelsProps {
  levels: string[];
  current: string;
  onSelect: (level: string) => void;
}

/**
 * The thinking ladder that used to be its own composer dropdown.
 *
 * It lives INSIDE the model picker now: model and level are one choice, and the
 * panel already owns the selected model's ladder. An empty ladder means the
 * model exposes no level, so the strip is not drawn at all rather than showing
 * a control that cannot change anything.
 */
export function ModelThinkingLevels({ levels, current, onSelect }: ModelThinkingLevelsProps) {
  if (levels.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Thinking level"
      className={`flex ${PICKER_BAND_HEIGHT} flex-wrap items-center gap-1 border-b border-ink/10 bg-canvas/30 pl-2.5 pr-2`}
    >
      <span className="inline-flex items-center gap-1 pr-1 text-[10px] font-semibold uppercase tracking-wider text-ink/40">
        {/* The same 18px rail the header and the section headings use. */}
        <span className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center">
          <Brain size={11} />
        </span>
        Thinking
      </span>
      {levels.map((level) => (
        <button
          key={level}
          type="button"
          aria-pressed={current === level}
          onClick={() => onSelect(level)}
          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors cursor-pointer ${
            current === level
              ? 'border-ink/20 bg-ink/10 font-semibold text-ink'
              : 'border-ink/10 text-ink/60 hover:bg-ink/5'
          }`}
        >
          {level}
        </button>
      ))}
    </div>
  );
}
