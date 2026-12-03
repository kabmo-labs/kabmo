/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Plan and Goal mode toggles for the composer toolbar.
 *
 * Two icon-only buttons beside the access selector. They are pressed states,
 * not menus: `aria-pressed` carries the mode, the `title` and `aria-label` name
 * it (a bare `<svg onClick>` is unreachable by keyboard and unreadable to a
 * screen reader — the rule the editor and diff toolbars already follow).
 *
 * ## Why the strip drops its labels on a measured width
 *
 * The composer sits in a chat panel that can be 320px wide on a 1440px screen,
 * so viewport breakpoints are the wrong axis: `sm:` would keep every label on
 * and overflow the panel. Each button therefore drops its LABEL and keeps the
 * icon when the card is narrower than `COMPOSER_NARROW_MAX_WIDTH_PX`
 * (`useComposerNarrow`), which is what the diff toolbar learned when a 361px
 * action strip overflowed a 296px box with no scrollbar to say so.
 *
 * The verdict is a PROP, not a container query, because the same measurement
 * decides WHICH ROW hosts these two buttons: below the threshold the composer
 * renders them in the attachment row (a wrapping row) instead of the toolbar,
 * and CSS cannot move a control between rows. One flag, one threshold — a
 * `@[420px]` copy beside it is how the labels came on at a width where the row
 * had no room for them.
 *
 * ## Why the fill lives on an inner span
 *
 * `.tap-chip` is a real 44x44 target under `(pointer: coarse)` (see
 * `tailwind.css`). Painting the active state on the BUTTON therefore turned a
 * 12px glyph into a 44x44 ink block: two of them sat side by side in the
 * phone's attachment row with 2px between, and the pressed state read as a
 * slab, not a chip. The hit area must keep the touch floor; the paint must
 * shrink-wrap the content inside it. On a fine pointer the inner span is the
 * button's whole box, so the desktop measurement is unchanged.
 *
 * ## Why Goal opens a modal
 *
 * Plan mode is a boolean: on means "explore before editing". Goal mode is not —
 * it needs an objective and, optionally, a token budget, and omp refuses
 * `createGoal` without an objective. So the Goal button opens `GoalModal` when
 * it is off, and offers pause/resume/drop when it is on.
 */

import { Target } from 'lucide-preact';
import type { GoalRecord } from '@kabmo-labs/kabmo-omp/mode/types';
import type { ArmedGoal } from '@kabmo-labs/kabmo-omp/mode/actions';
import type { SessionModeState } from '@kabmo-labs/kabmo-harness/session-modes';
import { SessionModeDropdown } from '@/client/components/workspace/chat-timeline/chat-input/SessionModeDropdown';
import { ComposerModeIcon } from '@/client/components/workspace/chat-timeline/chat-input/mode-icons';
import { actionBox } from '@/client/components/workspace/chat-timeline/chat-input/action-base';

export interface ModeTogglesProps {
  plan: boolean;
  goal: boolean;
  /** A goal set but not started: the next message is its first turn. */
  goalArm: ArmedGoal | null;
  goalRecord: GoalRecord | null;
  /** A mode command is in flight; the buttons stay responsive but read as
   *  pending so a slow child cannot look like a dead button. */
  pending: boolean;
  onTogglePlan: (enabled: boolean) => void;
  onOpenGoal: () => void;
  /** Whether Plan is offered at all. Hidden while Goal is on: omp refuses to
   *  enter one mode while the other is active, so offering both would present a
   *  button whose only outcome is an error. */
  planAvailable: boolean;
  /** Whether Goal is offered at all: a non-omp ACP agent has no `/kabmo-mode`
   *  extension, so the button could only produce a refusal. */
  goalAvailable: boolean;
  /** The agent's own mode selector. When it has more than one value the
   *  dropdown replaces the Plan button, so plan is still reachable. */
  mode?: SessionModeState | null;
  onSelectMode?: (value: string) => void;
  /** Too narrow for labels: glyph-only buttons (see `useComposerNarrow`). */
  iconOnly?: boolean;
}

/** omp's own footer shows goal token usage beside the mode indicator; that
 *  figure now lives in the goal strip above the composer (`GoalBanner`), where
 *  it has room for the budget, the time and the turn count. Keeping a second
 *  copy here meant two spellings of the same number in a 320px panel. */
function goalTitle(goal: boolean, record: GoalRecord | null): string {
  if (!goal) return 'Goal mode: off — click to set an objective';
  if (!record) return 'Goal mode: on';
  const used = record.tokensUsed.toLocaleString();
  const budget = record.tokenBudget !== undefined ? ` / ${record.tokenBudget.toLocaleString()}` : '';
  return `Goal: ${record.status} — ${used}${budget} tokens. Click to manage.`;
}

export function ModeToggles({
  plan,
  goal,
  goalArm,
  goalRecord,
  pending,
  onTogglePlan,
  onOpenGoal,
  planAvailable,
  goalAvailable,
  mode,
  onSelectMode,
  iconOnly = false,
}: ModeTogglesProps) {
  // More than one mode: the dropdown can express every value, including plan,
  // so the single-purpose Plan button would be a second control for one item.
  const hasModeMenu = Boolean(mode && mode.values.length > 1 && onSelectMode);
  // On the phone arrangement each chip takes the action cluster's own box, so
  // the Goal chip's glyph lands on the Stop/Send column instead of 2px inside
  // it, and the pair is spaced like the row's other controls. Labels keep
  // their content width on the desktop toolbar.
  const chipBox = iconOnly ? actionBox(true) : '';
  return (
    <div className={`flex items-center ${iconOnly ? 'gap-1.5' : 'gap-0.5'}`}>
      {hasModeMenu && mode && onSelectMode && (
        <SessionModeDropdown mode={mode} pending={pending} onSelect={onSelectMode} iconOnly={iconOnly} />
      )}
      {!hasModeMenu && planAvailable && (
        <button
          type="button"
          onClick={() => onTogglePlan(!plan)}
          aria-pressed={plan}
          aria-label={plan ? 'Leave plan mode' : 'Enter plan mode'}
          title={plan ? 'Plan mode is on — the agent explores before editing' : 'Plan mode: explore and draft before any edit'}
          className={`tap-chip ${chipBox} flex items-center justify-center rounded transition-colors cursor-pointer ${pending ? 'opacity-60' : ''}`}
        >
          <span className={`flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors ${
            plan ? 'bg-ink text-canvas' : 'text-muted hover:bg-ink/5'
          }`}>
            <ComposerModeIcon kind="plan" size={12} className={plan ? '' : 'text-ink/60'} />
            {!iconOnly && <span className="whitespace-nowrap">Plan</span>}
          </span>
        </button>
      )}

      {/* An ARMED goal is not a running one: the button names it as waiting,
          so "on" never claims work that has not started. Hidden entirely when
          the harness cannot express a goal — see `goalAvailable`. */}
      {goalAvailable && (
      <button
        type="button"
        onClick={onOpenGoal}
        aria-pressed={goal || Boolean(goalArm)}
        aria-label={goalArm ? 'Edit the armed goal' : goal ? 'Manage the active goal' : 'Set a goal'}
        title={goalArm ? 'Goal armed: it starts with your next message' : goalTitle(goal, goalRecord)}
        className={`tap-chip ${chipBox} flex items-center justify-center rounded transition-colors cursor-pointer ${pending ? 'opacity-60' : ''}`}
      >
        <span className={`flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors ${
          goal ? 'bg-ink text-canvas' : goalArm ? 'border border-dashed border-ink/30 text-muted' : 'text-muted hover:bg-ink/5'
        }`}>
          <Target size={12} className={goal ? '' : 'text-ink/60'} />
          {!iconOnly && <span className="whitespace-nowrap">Goal</span>}
        </span>
      </button>
      )}
    </div>
  );
}
