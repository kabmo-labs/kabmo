import type { AIModelOption } from '@/shared/types';
import { ModelDropdown } from '@/client/components/workspace/model-dropdown/index';
import { AccessDropdown } from '@/client/components/workspace/chat-timeline/chat-input/AccessDropdown';
import { ModeToggles } from '@/client/components/workspace/chat-timeline/chat-input/ModeToggles';
import { PluginComposerActions } from '@/client/components/workspace/chat-timeline/chat-input/PluginComposerSlots';
import { VoiceButton } from '@/client/components/workspace/chat-timeline/chat-input/VoiceButton';
import { StopButton } from '@/client/components/workspace/chat-timeline/chat-input/StopButton';
import { PauseButton } from '@/client/components/workspace/chat-timeline/chat-input/PauseButton';
import { SendButton } from '@/client/components/workspace/chat-timeline/chat-input/SendButton';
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
  /** True when ComposerRows rendered the phone's queue Send in the draft row. */
  phoneSendInDraft?: boolean;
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
 * Mobile swaps the pair while a run is in flight: Stop takes the toolbar's
 * bottom-right corner and Send moves to the draft row's right slot, so a touch
 * keyboard with no Enter-to-send still has a way to submit a follow-up —
 * queued or steering.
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
  phoneSendInDraft = true,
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
  // Mobile swaps the action pair while a run is in flight: Stop takes the
  // bottom-right corner of the toolbar and Send moves to the draft row's right
  // slot (ComposerRows). A composer with no Stop handler (the New Chat modal)
  // keeps Send in the toolbar. `actionBox` keeps both hosts' boxes equal.
  const showStop = chatInFlight && (!isMobile || Boolean(onStop));
  // A compact phone card removes the draft row (and with it the draft-row
  // Send), so Send falls back to the toolbar, still left of the corner Stop.
  const showSend = !isMobile || !showStop || !phoneSendInDraft;
  // An agent that never sends `session/request_permission` (measured: jcode,
  // pi-acp behind `pi`/`omo`) has nothing for the three tiers to answer, so the
  // chip is not drawn at all — see `harnessRaisesApprovals`.
  const accessAvailable = showAccess && harnessRaisesApprovals(harness);

  const stopButton = showStop ? <StopButton onStop={onStop} isMobile={isMobile} /> : null;
  const sendButton = showSend ? (
    <SendButton onSend={onSend} sendDisabled={sendDisabled} inFlight={chatInFlight} isMobile={isMobile} />
  ) : null;
  const paused = modes?.paused;
  const onTogglePause = modes?.onTogglePause;
  const pauseButton = onTogglePause && paused !== undefined && (paused || chatInFlight)
    ? <PauseButton paused={paused} onToggle={onTogglePause} isMobile={isMobile} />
    : null;
  // Desktop keeps Stop left of Send; on a phone Stop always owns the last
  // slot (the bottom-right corner), so a compact card puts Send before it and
  // Pause/Resume sits just left of Stop.
  const actionPair = isMobile && showStop
    ? [sendButton, pauseButton, stopButton]
    : [pauseButton, stopButton, sendButton];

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
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-shrink-0">
        {/* Plugin contributions sit before the built-in controls, in store
            order. An empty slot renders nothing, so this row is unchanged. */}
        <PluginComposerActions text={text} isSubmitting={chatInFlight} />
        {/* The mic lives here on BOTH layouts. */}
        <VoiceButton
          supported={voiceSupported}
          listening={voiceListening}
          busy={voiceBusy}
          hint={voiceHint}
          onToggle={onVoiceToggle}
          isMobile={isMobile}
        />
        {actionPair}
      </div>
    </div>
  );
}
