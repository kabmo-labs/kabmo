/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The question list of the grouped `ask` form (`FormAsk`): every question at
 * once, with swipe decks (`<booldeck>` cards) drawn as one deck per run.
 *
 * Split out of `FormAsk` at the 350-line ceiling: the submit state machine
 * owns the rest of that file. The deck run detection lives here because a run
 * needs every card of the run: only the run's first card renders the
 * `SwipeDeck`, the rest are its stack.
 */

import { AnswerList, QuestionCard } from '@/client/components/workspace/chat-timeline/tool-renderers/ask-panel/QuestionCard';
import { OptionRow } from '@/client/components/workspace/chat-timeline/tool-renderers/ask-panel/OptionRow';
import { SwipeDeck } from '@/client/components/workspace/chat-timeline/tool-renderers/ask-panel/SwipeDeck';
import { partsFor, type Pick } from '@/client/components/workspace/chat-timeline/tool-renderers/ask-panel/form-picks';
import { isOtherOption } from '@/shared/lib/chat/ask-questions';
import type { AskAnswer, AskQuestion } from '@/shared/lib/chat/ask-form/types';

interface QuestionListProps {
  questions: AskQuestion[];
  picks: Record<number, Pick>;
  recorded: (AskAnswer | null)[];
  /** Whether the machine is sending — controls render inert only then. */
  sending: boolean;
  /** The live frame's answer for one question, or null while unanswered. */
  answerFor: (index: number) => AskAnswer | null;
  onToggle: (index: number, label: string, multi: boolean) => void;
  onText: (index: number, text: string) => void;
  onUndo: () => void;
}

export function QuestionList({ questions, picks, recorded, sending, answerFor, onToggle, onText, onUndo }: QuestionListProps) {
  return (
    <>
      {questions.map((question, index) => {
        if (question.kind === 'card') {
          const prev = questions[index - 1];
          if (prev && prev.kind === 'card') return null;
          const cards: AskQuestion[] = [];
          for (let at = index; at < questions.length && questions[at].kind === 'card'; at += 1) cards.push(questions[at]);
          return (
            <SwipeDeck
              key={question.id ?? index}
              cards={cards}
              picks={picks}
              offset={index}
              onVerdict={(verdictIndex, label) => onToggle(verdictIndex, label, false)}
              disabled={sending}
              onUndo={onUndo}
            />
          );
        }
        const answer = answerFor(index);
        const pick = picks[index] ?? { selected: [], text: '' };
        return (
          <QuestionCard
            key={question.id ?? index}
            index={index}
            total={questions.length}
            header={question.header}
            question={question.question}
            multi={question.multi === true}
            answered={answer !== null}
          >
            {answer !== null ? (
              <AnswerList parts={partsFor(question, pick, recorded[index] ?? null)} />
            ) : (
              <>
                {question.kind === 'text' ? (
                  <textarea
                    rows={3}
                    value={pick.text}
                    disabled={sending}
                    placeholder="Type your answer…"
                    aria-label={`Your answer for question ${index + 1}`}
                    onInput={(event) => onText(index, event.currentTarget.value)}
                    className="mt-2 w-full rounded-md border border-ink/15 bg-canvas/40 px-2 py-1 font-mono text-[11.5px] text-ink outline-none focus:border-ink disabled:opacity-50"
                  />
                ) : (
                  <>
                    <div className="mt-2 space-y-1" role={question.multi === true ? 'group' : 'radiogroup'}>
                      {question.options.filter((option) => !isOtherOption(option.label)).map((option, optionIndex) => (
                        <OptionRow
                          key={option.label}
                          label={option.label}
                          description={option.description}
                          multi={question.multi === true}
                          checked={pick.selected.includes(option.label)}
                          suggested={question.recommended === optionIndex}
                          disabled={sending}
                          onClick={() => onToggle(index, option.label, question.multi === true)}
                        />
                      ))}
                    </div>
                    <input
                      type="text"
                      value={pick.text}
                      disabled={sending}
                      placeholder="Or type your own…"
                      aria-label={`Your own answer for question ${index + 1}`}
                      onInput={(event) => onText(index, event.currentTarget.value)}
                      className="mt-2 w-full rounded-md border border-ink/15 bg-canvas/40 px-2 py-1 text-[11.5px] text-ink outline-none focus:border-ink disabled:opacity-50"
                    />
                  </>
                )}
              </>
            )}
          </QuestionCard>
        );
      })}
    </>
  );
}
