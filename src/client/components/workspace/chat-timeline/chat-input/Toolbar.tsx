import { Send, Square } from 'lucide-preact';
import type { AIModelOption } from '@/shared/types';
import { ModelDropdown } from '@/client/components/workspace/model-dropdown/index';
import { AccessDropdown } from '@/client/components/workspace/chat-timeline/chat-input/AccessDropdown';
import { ModeToggles } from '@/client/components/workspace/chat-timeline/chat-input/ModeToggles';
import { PluginComposerActions } from '@/client/components/workspace/chat-timeline/chat-input/PluginComposerSlots';
import { VoiceButton } from '@/client/components/workspace/chat-timeline/chat-input/VoiceButton';
import { ACTION_BASE } from '@/client/components/workspace/chat-timeline/chat-input/action-base';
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

  /* Stop and Send are ICON-ONLY: no plate, no fill, no shadow. The colour
     moved onto the glyph, and it has to sit ON THE SVG: the icon mode's paint
     rule is stated on `svg.lucide` at (0,2,1) and beats a single utility, so
     `authorColourRules` keys on `svg[class~="text-error-text"]` to keep the
     token. On the button the glyph would take the mode's hashed hue.

     `-text` is the palette's signal solved to 4.5:1 against paper and canvas;
     the raw `text-error-text`/`text-info-text` measures 2.73:1 and 1.94:1 on
     the worst palettes, under the 3:1 graphic floor for a 12px glyph.
     Monochrome still paints the pair ink — its pass is (0,5,1) and outranks
     the utility — so the hue survives only in the colour mode, which is the
     mode that asks for chroma.

     Hover is opacity, never a background: a `hover:bg-*` would put the
     rectangle back on hover and the control would read as a button again.
     `disabled:hover` re-states the resting opacity because `:hover` matches a
     disabled button too — without it, pointing at a barred Send would
     brighten it. */
  const stopButton = showStop ? (
    <button
      type="button"
      onClick={onStop}
      className={`${ACTION_BASE} ${actionSize} hover:opacity-70`}
      title="Stop generation"
      aria-label="Stop generation"
    >
      <Square size={iconSize} className="fill-current text-error-text" />
    </button>
  ) : null;

  const sendButton = (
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
  );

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
            {...(showThinking
              ? { thinkingLevels, currentThinking, onSelectThinking }
              : {})}
            harness={harness}
            harnessEditable={harnessEditable}
            onSelectHarness={onSelectHarness}
            isMobile={isMobile}
            className="min-w-0"
          />
        )}

        {showModel && accessAvailable && <div className="w-[1px] h-3 bg-ink/10" />}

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
        {/* On a phone the mic lives at the RIGHT OF THE DRAFT (right of the
            textarea, above Send), not in this row: it was a third control
            beside Send in a row whose left cluster already fills the width.
            Desktop keeps it in the action cluster where it has always been. */}
        {!isMobile && (
          <VoiceButton
            supported={voiceSupported}
            listening={voiceListening}
            busy={voiceBusy}
            hint={voiceHint}
            onToggle={onVoiceToggle}
            isMobile={false}
          />
        )}
        {stopButton}
        {sendButton}
      </div>
    </div>
  );
}
