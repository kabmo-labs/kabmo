import { Loader2, Mic, MicOff, Send, Square } from 'lucide-preact';
import type { AIModelOption } from '@/shared/types';
import { ModelDropdown } from '@/client/components/workspace/model-dropdown/index';
import { ThinkingLevelDropdown } from '@/client/components/workspace/chat-timeline/chat-input/ThinkingLevelDropdown';
import { AccessDropdown } from '@/client/components/workspace/chat-timeline/chat-input/AccessDropdown';
import { ModeToggles } from '@/client/components/workspace/chat-timeline/chat-input/ModeToggles';
import { PluginComposerActions } from '@/client/components/workspace/chat-timeline/chat-input/PluginComposerSlots';
import type { ComposerModes } from '@/client/components/workspace/chat-timeline/chat-input/modes-props';
import { DEFAULT_APPROVAL_MODE, type ApprovalMode } from '@kabmo-labs/kabmo-omp/access-mode';
import { harnessRaisesApprovals } from '@kabmo-labs/kabmo-harness/catalog';

export interface ComposerToolbarProps {
  isMobile: boolean;
  /** Null until `/api/models` resolves — the dropdown renders its own placeholder. */
  selectedModel: AIModelOption | null;
  onSelectModel: (model: AIModelOption) => void;
  thinkingLevels: string[];
  currentThinking: string;
  onSelectThinking: (level: string) => void;
  /** Thinking pill inside the model dropdown; mirrors onSelectThinking so both
   *  entry points reach the live session. */
  onThinkingLevelChange?: (level: string) => void;
  isGenerating: boolean;
  /**
   * The CHAT-level "a run is in flight" flag (`timelineRunning`) — the
   * server-tracked `stream` status OR this client's own run. The Stop button
   * asks THIS: a run this page did not start (another tab, a scheduled task,
   * the goal driver's continuation, a page that reattached to the stream)
   * still has to be stoppable, and the sidebar spinner already says it is
   * running. Reading `isGenerating` alone hid Stop for exactly those runs.
   * Falls back to `isGenerating` for a composer with no chat turn (the New
   * Chat modal, the side-question form).
   */
  chatRunning?: boolean;
  onStop?: () => void;
  onSend: () => void;
  /** Send is blocked while no workspace context is selected or nothing is typed. */
  sendDisabled: boolean;
  accessMode?: ApprovalMode;
  onSelectAccess?: (mode: ApprovalMode) => void;
  /** Which selectors render; all true for the chat, all false for a side question. */
  showModel?: boolean;
  showThinking?: boolean;
  showAccess?: boolean;
  /** Plan/Goal toggles. Omitted by a composer that does not own a chat turn. */
  modes?: ComposerModes;
  /** Opens the Goal modal, owned by `ChatInput`. */
  onOpenGoal?: () => void;
  /** Voice input controls. */
  voiceSupported?: boolean;
  voiceListening?: boolean;
  /** True from release until the transcript lands; the button shows a spinner. */
  voiceBusy?: boolean;
  /** Engine + language the next utterance will use, for the tooltip. */
  voiceHint?: string;
  onVoiceToggle?: () => void;
  /** The draft, handed to a plugin `composerAction` at render time. */
  text?: string;
  /** Which harness runs this chat, and whether the strip is drawn at all. */
  harness?: string;
  harnessEditable?: boolean;
  onSelectHarness?: (harness: string) => void;
}

/**
 * The chat's two ACTION controls, one geometry.
 *
 * They used to state their own boxes: `rounded` on send (4px, below DESIGN.md
 * §5's 6-8px control radius) and `rounded-md` on a phone's stop, so the pair
 * disagreed on radius and only agreed on size by coincidence. Both are 28px on
 * a desktop and 32px on a phone, from ONE pair of classes below, so a future
 * size change cannot land on one control and miss the other.
 *
 * `focus-visible` is not decoration: the send and stop controls had no focus
 * treatment at all, so the two controls that start and end a turn were the only
 * interactive elements in the composer a keyboard user could not see. The ring
 * is ink at 50%, not the `/20`-`/30` the timeline cards use: WCAG 1.4.11 wants
 * 3:1 for a focus indicator, and on `paper` the ramp measures `/30` 1.97, `/45`
 * 2.96 and `/50` 3.43. It is offset by 2px of the card's own paper so the ring
 * never touches the glyph it surrounds. The voice control shares this base
 * because it is the third member of the same cluster.
 *
 * The transition is Tailwind's own `transition` (colour, background, border,
 * box-shadow, transform), not a hand-listed property set: those are the five
 * things this button can change, and they are the default for a reason.
 */
const ACTION_BASE =
  'tap-target flex items-center justify-center rounded-lg flex-shrink-0 cursor-pointer ' +
  'transition duration-150 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/50 ' +
  'focus-visible:ring-offset-2 focus-visible:ring-offset-paper';

/**
 * Bottom config row of the composer: model + thinking + access + plan/goal
 * selectors on the left, Stop/Send on the right.
 *
 * `isMobile` here is the CARD's verdict, not the shell's: `ChatInput` reports
 * the phone arrangement for a desktop column narrower than
 * `COMPOSER_NARROW_MAX_WIDTH_PX` too (`useComposerNarrow`), which is why this
 * row states the phone's geometry and icon-only chips when the panel is
 * squeezed. The labels used to hang off a `@[420px]` container query, so they
 * came on at a width where the row had no room for them — measured at a 521px
 * card: the model chip squeezed to 41px and painted `kenari` over the thinking
 * chip beside it.
 *
 * Stop never displaces Send on mobile: a touch keyboard has no Enter-to-send
 * (see ComposerTextarea `variant`), so hiding Send mid-run would leave no way to
 * submit a follow-up — queued or steering.
 */
export function ComposerToolbar({
  isMobile,
  selectedModel,
  onSelectModel,
  thinkingLevels,
  currentThinking,
  onSelectThinking,
  onThinkingLevelChange,
  isGenerating,
  chatRunning,
  onStop,
  onSend,
  sendDisabled,
  accessMode = DEFAULT_APPROVAL_MODE,
  onSelectAccess,
  showModel = true,
  showThinking = true,
  showAccess = true,
  modes,
  onOpenGoal,
  voiceSupported,
  voiceListening,
  voiceBusy,
  voiceHint,
  onVoiceToggle,
  text = '',
  harness,
  harnessEditable = true,
  onSelectHarness,
}: ComposerToolbarProps) {
  const chatInFlight = chatRunning ?? isGenerating;
  const showStop = chatInFlight && (isMobile ? Boolean(onStop) : true);
  // The pair's box, and its glyph, from the one layout flag: 32px on a phone
  // (the touch floor's real geometry) and 28px on the desktop toolbar the
  // comment above measured.
  const actionSize = isMobile ? 'w-8 h-8' : 'w-7 h-7';
  const iconSize = isMobile ? 14 : 12;
  // An agent that never sends `session/request_permission` (measured: jcode,
  // pi-acp behind `pi`/`omo`) has nothing for the three tiers to answer, so the
  // chip is not drawn at all — see `harnessRaisesApprovals`.
  const accessAvailable = showAccess && harnessRaisesApprovals(harness);

  return (
    <div
      // No separator and no tinted strip: the composer is one card, so its
      // toolbar shares the card's surface. `rounded-b-[inherit]` still follows
      // the frame (the phone's stretched composer is `rounded-none`).
      // `py-1.5`, and the phone's controls are `w-8 h-8`: measured on a Pixel 7,
      // the row was 56px tall for a 40px button, which made the composer's
      // footer read as a second, heavier bar under the draft. A 32px target
      // still clears the 28px minimum for a touch control while bringing the
      // row to 44px — the same height as the compact textarea above it.
      className="composer-toolbar-row flex items-center justify-between rounded-b-[inherit] px-3 py-1.5"
    >
      <div className={`flex items-center min-w-0 ${isMobile ? 'space-x-1' : 'space-x-2'}`}>
        {showModel && (
          <ModelDropdown
            selectedModel={selectedModel ?? undefined}
            onSelectModel={onSelectModel}
            onThinkingLevelChange={onThinkingLevelChange}
            harness={harness}
            harnessEditable={harnessEditable}
            onSelectHarness={onSelectHarness}
            isMobile={isMobile}
            className="min-w-0"
          />
        )}

        {showModel && showThinking && <div className="w-[1px] h-3 bg-ink/10" />}

        {showThinking && (
          <ThinkingLevelDropdown
            thinkingLevels={thinkingLevels}
            currentThinking={currentThinking}
            onSelect={onSelectThinking}
            iconOnly={isMobile}
          />
        )}

        {(showModel || showThinking) && accessAvailable && <div className="w-[1px] h-3 bg-ink/10" />}

        {accessAvailable && onSelectAccess && (
          <AccessDropdown
            value={accessMode}
            onSelect={onSelectAccess}
            harness={harness}
            iconOnly={isMobile}
            ladder={modes?.accessLadder ?? null}
            {...(modes?.onSelectSessionMode ? { onSelectLadder: modes.onSelectSessionMode } : {})}
          />
        )}

        {/* On a narrow composer the mode toggles live in the row above (the
            attachment row), because this one is a single line already filled by
            the model/thinking/access cluster plus voice+send: a third group here
            pushed voice under the model label. On a wide desktop there is room. */}
        {!isMobile && showAccess && modes && onOpenGoal && (
          <>
            <div className="w-[1px] h-3 bg-ink/10" />
            <ModeToggles
              plan={modes.plan}
              goal={modes.goalOpen}
              goalArm={modes.goalArm}
              goalRecord={modes.goalRecord}
              pending={modes.pending}
              onTogglePlan={modes.onTogglePlan}
              onOpenGoal={onOpenGoal}
              planAvailable={modes.planAvailable}
              goalAvailable={modes.goalAvailable}
              mode={modes.sessionMode ?? null}
              onSelectMode={modes.onSelectSessionMode}
            />
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-shrink-0">
        {/* Plugin contributions sit before the built-in controls, in store
            order. An empty slot renders nothing, so this row is unchanged. */}
        <PluginComposerActions text={text} isSubmitting={chatInFlight} />
        {/* Voice input — only when the browser can capture audio. Idle ▸ mic,
            recording ▸ pulsing red mic-off, transcribing ▸ spinner. It shares
            the action pair's geometry: it is the third control of one cluster,
            and a 4px radius beside two 8px ones was the same class of drift
            this file's `ACTION_BASE` exists to stop. */}
        {voiceSupported && (
          <button
            type="button"
            onClick={onVoiceToggle}
            disabled={voiceBusy}
            className={`${ACTION_BASE} ${actionSize} ${
              voiceBusy
                ? 'text-ink/40 cursor-wait'
                : voiceListening
                  ? 'bg-error-text text-canvas animate-pulse shadow-xs'
                  : 'text-ink/50 hover:text-ink hover:bg-ink/10'
            }`}
            title={
              voiceBusy
                ? 'Transcribing…'
                : voiceListening
                  ? 'Stop recording'
                  : `Voice input — ${voiceHint ?? 'speech-to-text'}`
            }
          >
            {voiceBusy ? (
              <Loader2 size={iconSize} className="animate-spin" />
            ) : voiceListening ? (
              <MicOff size={iconSize} />
            ) : (
              <Mic size={iconSize} />
            )}
          </button>
        )}

        {/* Stop and Send are ICON-ONLY: no plate, no fill, no shadow. The colour
            moved onto the glyph, and it has to sit ON THE SVG: the icon mode's
            paint rule is stated on `svg.lucide` at (0,2,1) and beats a single
            utility, so `authorColourRules` keys on `svg[class~="text-error-text"]`
            to keep the token. On the button the glyph would take the mode's
            hashed hue.

            `-text` is the palette's signal solved to 4.5:1 against paper and
            canvas; the raw `text-error-text`/`text-info-text` measures 2.73:1 and 1.94:1
            on the worst palettes, under the 3:1 graphic floor for a 12px glyph.
            Monochrome still paints the pair ink — its pass is (0,5,1) and
            outranks the utility — so the hue survives only in the colour mode,
            which is the mode that asks for chroma.

            Hover is opacity, never a background: a `hover:bg-*` would put the
            rectangle back on hover and the control would read as a button
            again. `disabled:hover` re-states the resting opacity because
            `:hover` matches a disabled button too — without it, pointing at a
            barred Send would brighten it. */}
        {showStop && (
          <button
            type="button"
            onClick={onStop}
            className={`${ACTION_BASE} ${actionSize} hover:opacity-70`}
            title="Stop generation"
            aria-label="Stop generation"
          >
            <Square size={iconSize} className="fill-current text-error-text" />
          </button>
        )}

        <button
          type="button"
          onClick={onSend}
          disabled={sendDisabled}
          className={`${ACTION_BASE} ${actionSize} hover:opacity-70 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:opacity-40`}
          title={chatInFlight ? 'Queue follow-up message' : 'Send message'}
          aria-label={chatInFlight ? 'Queue follow-up message' : 'Send message'}
        >
          <Send size={iconSize} className="ml-px text-info-text" />
        </button>
      </div>
    </div>
  );
}
