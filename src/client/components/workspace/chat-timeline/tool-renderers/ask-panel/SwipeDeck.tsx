/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The `<booldeck>` swipe deck (omp 19.4.0), drawn in the timeline instead of a
 * modal — the same surface every other `ask` question uses.
 *
 * omp's terminal deck shows one card from a stack: swipe right for yes, left
 * for no, up to skip, with a pip per card and a tally (`7 Keep · 2 Drop · 1
 * skipped`) once every card is decided. A card it cannot animate is the same
 * deck without flight: the top card first with its three verdict buttons
 * (`♥` yes, `✕` no, `↑` skip) and `↺` undo, a pip per card, the next card
 * waiting under it, and the tally when the deck is done. Verdicts ride as the
 * question's `options` (values `yes`/`no`/`skip`), so the one-Submit form
 * builder carries them without a second convention.
 */

import { useEffect, useRef } from 'preact/hooks';
import { CheckCircle2 } from 'lucide-preact';
import type { AskQuestion } from '@/shared/lib/chat/ask-form/types';
import type { FormPick } from '@/shared/lib/chat/ask-form/data';

/** One card verdict, in omp's order: yes, no, skip. */
export type Verdict = 'yes' | 'no' | 'skip';

/** The verdict a picked row carries, by its fixed value (never its label). */
export function verdictOf(question: AskQuestion, picked: readonly string[]): Verdict | undefined {
  const option = question.options.find(
    (candidate) => candidate.value === picked[0] || candidate.label === picked[0],
  );
  const value = option?.value ?? picked[0];
  return value === 'yes' || value === 'no' || value === 'skip' ? value : undefined;
}

/** omp's label for a verdict: the side's own label, `Skip` for a skip. */
export function verdictLabel(question: AskQuestion, verdict: Verdict): string {
  if (verdict === 'skip') return 'Skip';
  return question.options.find((candidate) => candidate.value === verdict)?.label ?? (verdict === 'yes' ? 'Yes' : 'No');
}

/** omp's tally: `7 Keep · 2 Drop · 1 skipped`, skipping zero verdicts. */
export function tallyOf(cards: readonly AskQuestion[], picks: Record<number, FormPick>, offset: number): string | undefined {
  const counts: Record<Verdict, number> = { yes: 0, no: 0, skip: 0 };
  for (const [index, card] of cards.entries()) {
    const verdict = verdictOf(card, picks[offset + index]?.selected ?? []);
    if (verdict) counts[verdict] += 1;
  }
  const parts: string[] = [];
  for (const verdict of ['yes', 'no', 'skip'] as const satisfies readonly Verdict[]) {
    if (counts[verdict] === 0) continue;
    const labels = [...new Set(cards.map((card) => verdictLabel(card, verdict)))];
    const label = labels.length === 1 ? labels[0] : verdict === 'yes' ? 'Yes' : 'No';
    parts.push(`${counts[verdict]} ${verdict === 'skip' ? 'skipped' : label}`);
  }
  return parts.length ? parts.join(' · ') : undefined;
}

interface SwipeDeckProps {
  /** Every card question of the deck, in form order. */
  cards: AskQuestion[];
  /** Picks by question index (the timeline answers read these). */
  picks: Record<number, FormPick>;
  /** Offset of the deck's first card in the form's question list. */
  offset: number;
  /** Choose a verdict for one card. */
  onVerdict: (index: number, label: string) => void;
  /** Disable every control once the answers are on the wire. */
  disabled?: boolean;
  /** Drop the last verdict (omp's `↺`). */
  onUndo?: () => void;
}

/**
 * The deck: the first undecided card on top with its three verdicts, a pip per
 * card, the cards under it, and the tally when every card is decided.
 */
export function SwipeDeck({ cards, picks, offset, onVerdict, disabled, onUndo }: SwipeDeckProps) {
  const focusRef = useRef<HTMLDivElement>(null);

  // The deck owns the keyboard while it is on screen: arrows decide the top
  // card, Enter submits once every card is decided. Mirrors the terminal
  // deck's key map without overriding the app's shortcuts.
  useEffect(() => {
    if (disabled || !focusRef.current) return;
    const node = focusRef.current;
    const onKey = (event: KeyboardEvent) => {
      const verdicts = cards.map((card, index) => verdictOf(card, picks[offset + index]?.selected ?? []));
      const top = verdicts.findIndex((verdict) => verdict === undefined);
      const verdictByKey: Record<string, Verdict> = {
        ArrowRight: 'yes',
        ArrowLeft: 'no',
        ArrowUp: 'skip',
      };
      const verdict = verdictByKey[event.key];
      if (verdict && top >= 0) {
        event.preventDefault();
        onVerdict(offset + top, verdictLabel(cards[top], verdict));
        return;
      }
      if (event.key === 'Backspace' && onUndo) {
        event.preventDefault();
        onUndo();
      }
    };
    node.addEventListener('keydown', onKey);
    return () => node.removeEventListener('keydown', onKey);
  }, [cards, picks, offset, onVerdict, disabled, onUndo]);

  const verdicts = cards.map((card, index) => verdictOf(card, picks[offset + index]?.selected ?? []));
  const top = verdicts.findIndex((verdict) => verdict === undefined);
  const done = top === -1;
  const visible = cards
    .map((card, index) => ({ card, index, verdict: verdicts[index] }))
    .filter(({ index }) => done || index >= top - 1)
    .slice(0, 3);

  return (
    <div ref={focusRef} tabIndex={disabled ? undefined : 0} className="space-y-1.5 outline-none" aria-label="Swipe deck">
      <div className="flex items-center gap-1" aria-hidden="true">
        {cards.map((card, index) => {
          const verdict = verdicts[index];
          const tone =
            verdict === 'yes'
              ? 'text-success-text'
              : verdict === 'no'
                ? 'text-error-text'
                : verdict === 'skip'
                  ? 'text-ink/40'
                  : index === top
                    ? 'text-accent'
                    : 'text-ink/25';
          return (
            <span key={card.id ?? index} className={`text-[10px] ${tone}`}>
              {verdict ? '●' : index === top ? '◉' : '○'}
            </span>
          );
        })}
        <span className="ml-auto font-mono text-[10px] text-ink/40">
          {done ? `${cards.length} of ${cards.length}` : `${top + 1} of ${cards.length}`}
        </span>
      </div>

      {visible.map(({ card, index, verdict }) => (
        <div
          key={card.id ?? index}
          className={`rounded-lg border bg-paper p-2.5 ${index === top ? 'border-ink/25 shadow-xs' : 'border-ink/10 opacity-70'}`}
        >
          <div className="text-[12.5px] leading-relaxed text-ink/90 select-text">{card.question}</div>
          <div className="mt-1.5 flex items-center gap-1.5">
            {(['yes', 'no', 'skip'] as const satisfies readonly Verdict[]).map((candidate) => {
              const label = verdictLabel(card, candidate);
              const active = verdict === candidate;
              const tone =
                candidate === 'yes'
                  ? active
                    ? 'border-success/40 bg-success/10 text-success-text'
                    : 'border-ink/15 text-ink/70 hover:border-success/40 hover:text-success-text'
                  : candidate === 'no'
                    ? active
                      ? 'border-error/40 bg-error/10 text-error-text'
                      : 'border-ink/15 text-ink/70 hover:border-error/40 hover:text-error-text'
                    : active
                      ? 'border-ink/30 bg-ink/5 text-ink'
                      : 'border-ink/15 text-ink/70 hover:border-ink/40 hover:text-ink';
              const glyph = candidate === 'yes' ? '♥' : candidate === 'no' ? '✕' : '↑';
              return (
                <button
                  key={candidate}
                  type="button"
                  disabled={disabled}
                  onClick={() => onVerdict(offset + index, label)}
                  aria-label={`${label} — ${card.question}`}
                  aria-pressed={active}
                  className={`flex min-h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border px-2 text-[11.5px] font-medium transition-colors disabled:cursor-default disabled:opacity-40 ${tone}`}
                >
                  <span aria-hidden="true">{glyph}</span>
                  {label}
                </button>
              );
            })}
            {verdict && (
              <span className="flex shrink-0 items-center gap-1 text-[10.5px] font-medium text-ink/60">
                <CheckCircle2 size={11} className="text-success-text" />
                {verdictLabel(card, verdict)}
              </span>
            )}
            {onUndo && verdict !== undefined && index === verdicts.length - 1 && (
              <button
                type="button"
                disabled={disabled}
                onClick={onUndo}
                aria-label="Undo the last verdict"
                title="Undo (Backspace)"
                className="shrink-0 cursor-pointer rounded-md border border-ink/15 px-2 py-1 text-[11.5px] text-ink/70 transition-colors hover:border-ink/40 hover:text-ink disabled:cursor-default disabled:opacity-40"
              >
                ↺
              </button>
            )}
          </div>
        </div>
      ))}

      {onUndo && verdicts.some((verdict) => verdict !== undefined) && !done && (
        <div className="text-[10.5px] text-ink/45">
          <span className="font-mono">←</span> no · <span className="font-mono">→</span> yes ·{' '}
          <span className="font-mono">↑</span> skip · <span className="font-mono">⌫</span> undo
        </div>
      )}

      {done && (
        <div className="rounded-lg border border-ink/10 bg-paper p-2.5 text-center">
          <div className="text-[12.5px] font-medium text-ink/90">That’s every card</div>
          <div className="mt-1 text-[11.5px] text-ink/70">{tallyOf(cards, picks, offset)}</div>
        </div>
      )}
    </div>
  );
}
