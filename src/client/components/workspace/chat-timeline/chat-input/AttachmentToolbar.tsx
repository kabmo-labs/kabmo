import { useRef } from 'preact/hooks';
import type { ChangeEvent } from 'preact/compat';
import { File as FileIcon, Maximize2, Minimize2, Paperclip, X } from 'lucide-preact';
import type { Attachment } from '@/shared/types';
import { attachmentName } from '@/shared/lib/chat/attachments';
import { ModeToggles } from '@/client/components/workspace/chat-timeline/chat-input/ModeToggles';
import { actionBox } from '@/client/components/workspace/chat-timeline/chat-input/action-base';
import { WaitingDependencyPicker, type WaitingCandidate } from '@/client/components/workspace/chat-timeline/chat-input/WaitingDependencyPicker';
import type { ComposerModes } from '@/client/components/workspace/chat-timeline/chat-input/modes-props';

interface AttachmentToolbarProps {
  attachments: Attachment[];
  onFilesSelected: (files: File[]) => void;
  onRemove: (id: string) => void;
  /**
   * Plan/Goal toggles, hosted HERE on a phone and in the bottom toolbar on a
   * desktop. Both are supplied together or not at all: the row owns the
   * toggles only when it was handed the slice AND a way to open the modal.
   */
  modes?: ComposerModes;
  onOpenGoal?: () => void;
  /**
   * The stretch control, at the row's trailing edge. Omitted by a composer that
   * must not stretch (the New Chat modal owns its own card size, and the
   * side-question form sits inside a panel that is already sized).
   */
  expanded?: boolean;
  onToggleExpand?: () => void;
  /**
   * The phone's compact composer: the textarea is gone, so this row carries the
   * affordance that brings it back — a "Type here" target beside the paperclip.
   * Tapping it (or the card) is what expands the composer, which is why it is a
   * button rather than a label.
   */
  compact?: boolean;
  onExpandComposer?: () => void;
  /**
   * The composer is narrower than its label width (`useComposerNarrow`), so the
   * chips mounted here — Plan/Goal and the wait pick — keep their glyphs only.
   * Same flag that moved those toggles into this row.
   */
  iconOnly?: boolean;
  /**
   * "Wait for session" for the NEXT prompt, at the row's trailing edge just
   * before the stretch control — the same control the draft row shows on a chat
   * that has not started. Hidden while there is nothing to wait for and no pick
   * already made: an always-drawn chip would promise a session that does not
   * exist.
   */
  waiting?: {
    value: WaitingCandidate | null;
    candidates: WaitingCandidate[];
    onChange: (candidate: WaitingCandidate | null) => void;
  };
}

export function AttachmentToolbar({ attachments, onFilesSelected, onRemove, modes, onOpenGoal, expanded, onToggleExpand, compact = false, onExpandComposer, iconOnly = false, waiting }: AttachmentToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const showWaiting = Boolean(waiting && (waiting.value || waiting.candidates.length > 0));
  // The mode toggles take the row's trailing edge when they are here; otherwise
  // the wait pick (or, with neither, the stretch control) does.
  const modesTrailing = Boolean(modes && onOpenGoal);

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.currentTarget.files && e.currentTarget.files.length > 0) {
      onFilesSelected(Array.from(e.currentTarget.files));
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <>
      {/* No separator and no second surface: the card is ONE colour, so the
          header, the draft and the toolbar read as one panel. A hairline over
          a tinted strip made the composer look like three stacked bars. */}
      <div className="composer-attach-row flex items-center flex-wrap gap-1.5 px-3 py-2 text-ink/60">
        {/* `px-2 py-1` is not decoration: it is the SAME inset the toolbar row's
            leading chip (`ModelDropdown`'s trigger) uses, so the two rows' first
            marks share one column. With `p-1` the paperclip's ink started at
            18.75px from the card's edge while the harness mark below it started
            at 21.6px — a 3px staircase down the composer's left gutter (measured
            at 1400x900, card 684px).

            `justify-start` is what keeps that column on a touch screen: the
            44px floor from `.tap-target` widens this button past its content, and
            a centred glyph slid 8.75px off the harness mark under the Pixel 7
            profile. The extra hit area has to grow to the RIGHT of the glyph,
            never around it. */}
        <button
          onClick={() => fileInputRef.current?.click()}
          className="tap-target flex items-center justify-start hover:bg-ink/5 px-2 py-1 rounded transition-colors text-ink/60 hover:text-ink shrink-0"
          title="Attach file or image"
        >
          {/* `-ml-0.5` is the lucide art's own bearing, not a layout fix: the
              paperclip's path starts 1.75px inside its 14px box (24-unit
              viewBox, ink from 3), while the harness mark's viewBox is cropped
              to its path and starts at 0. Without it the ink column read 22.75
              vs 21. */}
          <Paperclip size={14} className="-ml-0.5" />
        </button>

        {/* The compact composer's own placeholder. The textarea is not rendered
            at all in that state, so this is the only thing that says the card
            is still a composer — and the only thing a tap can hit to bring the
            box back. It sits right beside the paperclip, where the text used to
            start, so the row keeps its reading order. */}
        {compact && (
          <button
            type="button"
            data-composer-reopen
            onClick={onExpandComposer}
            className="min-w-0 flex-1 text-left text-[13px] text-ink/40 truncate"
          >
            Type here
          </button>
        )}

        {attachments.map(att => (
          <div key={att.id} className="relative flex items-center bg-canvas border border-ink/10 rounded-md p-0.5 pr-6 text-xs shadow-sm group">
            {att.preview ? (
              <img src={att.preview} alt="preview" className="w-6 h-6 object-cover rounded-sm mr-1.5 border border-ink/5" />
            ) : (
              <div className="w-6 h-6 flex items-center justify-center bg-ink/5 rounded-sm mr-1.5 text-ink/60">
                <FileIcon size={12} />
              </div>
            )}
            <span className="truncate max-w-[120px] font-mono text-[10px] text-muted">{attachmentName(att)}</span>
            <button
              onClick={() => onRemove(att.id)}
              className="absolute right-0.5 top-1/2 -translate-y-1/2 p-0.5 text-ink/40 hover:text-error-text hover:bg-error/10 rounded transition-colors"
              title="Remove attachment"
            >
              <X size={10} />
            </button>
          </div>
        ))}

        {/* The NEXT prompt's wait pick. On a phone it leads the trailing group,
            to the LEFT of Plan/Goal: the mode pair is the column the user reads
            against Stop/Send, and a wait pick between them and the stretch
            control pushed the pair off that column. On a desktop the modes live
            in the bottom toolbar, so this is the last control before the
            stretch button. Its panel is portalled and placed from the trigger's
            rectangle, so it flips and scrolls instead of running off the window
            — the header sits at the bottom of a desktop viewport and at the top
            of a stretched phone one. */}
        {showWaiting && waiting && (
          <div className="ml-auto flex-shrink-0">
            <WaitingDependencyPicker
              candidates={waiting.candidates}
              value={waiting.value}
              onChange={waiting.onChange}
              iconOnly={iconOnly}
            />
          </div>
        )}

        {/* Plan/Goal sit HERE on a phone, not in the bottom row: that row is a
            single line whose left cluster (model, thinking, access) already
            fills it, so a third group pushed the voice button under the model
            label. `ml-auto` keeps the group on the row's trailing edge when no
            wait pick precedes it; with a pick, that control already took it. */}
        {modes && onOpenGoal && (
          <div className={`${showWaiting ? '' : 'ml-auto '}flex-shrink-0`}>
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
              iconOnly={iconOnly}
            />
          </div>
        )}

        {/* The stretch control, always last on the row. `ml-auto` unless a
            trailing group already took it, so the groups stay apart from the
            paperclip and the attachment chips. Its box comes from the action
            cluster's own pair, so its glyph sits on the Send/mic column below
            even where the row's `px-3` matches but the old `p-1` box did not. */}
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-pressed={Boolean(expanded)}
            // "Maximize", not "Expand": `chat.e2e.ts` collects the tool cards'
            // titles with `[aria-label^="Expand "]` and requires every one to
            // name its tool, so a second control spelled that way would be read
            // as a tool card whose title is "composer".
            aria-label={expanded ? 'Restore composer' : 'Maximize composer'}
            title={expanded ? 'Restore composer' : 'Maximize composer'}
            className={`tap-target ${modesTrailing || showWaiting ? '' : 'ml-auto '}${actionBox(iconOnly)} flex items-center justify-center rounded transition-colors shrink-0 ${
              expanded ? 'bg-ink/10 text-ink' : 'text-ink/60 hover:bg-ink/5 hover:text-ink'
            }`}
          >
            {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        )}
      </div>

      <input
        type="file"
        multiple
        className="hidden"
        ref={fileInputRef}
        onChange={handleFileSelect}
      />
    </>
  );
}
