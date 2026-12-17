import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Heart, ArrowDown, X } from 'lucide-preact';
import packageJson from '@/../package.json';
import type { UseUpdatesResult } from '@/client/hooks/ui/updates';
import type { ToastTone } from '@/shared/lib/ui/toast-duration';
import { BrandWordmark } from '@/client/components/common/brand-wordmark';
import { NotesDialog } from '@/client/components/layout/session-sidebar/about-modal/NotesDialog';
import { SocialLinks } from '@/client/components/layout/session-sidebar/about-modal/SocialLinks';
import { UpdateSection } from '@/client/components/layout/session-sidebar/about-modal/UpdateSection';
import { VersionLine } from '@/client/components/layout/session-sidebar/about-modal/VersionLine';
import { useKabmoEvent } from '@/client/hooks/ui/window-event';
import { useHarnesses } from '@/client/hooks/models/use-harnesses';
import { HarnessTable, harnessCategoryFor } from '@/client/components/layout/session-sidebar/about-modal/HarnessTable';
import { useHarnessVersions } from '@/client/hooks/models/use-harness-versions';
import { useHarnessUpdate } from '@/client/hooks/models/use-harness-update';
import { UpdateLogDialog } from '@/client/components/layout/session-sidebar/about-modal/UpdateLogDialog';
import { useDialogBehaviour } from '@/client/hooks/ui/dialog-behaviour';
import { usePresence } from '@/client/hooks/ui/presence';
import { useScrollableBelow } from '@/client/hooks/ui/scroll-bottom-hint';
import { usePrefersReducedMotion } from '@/client/hooks/ui/media-query';
import { OVERLAY_EXIT_MS } from '@/shared/lib/ui/motion';
import { UPDATE_POPUP_OPEN_EVENT } from '@/shared/lib/updates/popup-state';
import type { UpdateTarget } from '@kabmo-labs/kabmo-app-contracts/updates';
import { MAX_WIDTH as CARD_MAX_WIDTH } from '@/client/components/workspace/model-dropdown/popover-metrics';

export interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  updates: UseUpdatesResult;
  onToast?: (message: string, type?: ToastTone) => void;
  /**
   * Rendered by the phone's drawer. The dialog portals to `<body>`, so no
   * `.app-window` rule can reach it — this marker is what lets `floating.css`
   * give it the same card frame as the drawer and the settings sheet.
   */
  phone?: boolean;
}

export function AboutModal({ isOpen, onClose, updates, onToast, phone = false }: AboutModalProps) {
  // Which product's "what am I running" notes are open. The dialog draws above
  // this panel instead of replacing it, so closing it returns here.
  const [notesTarget, setNotesTarget] = useState<UpdateTarget | null>(null);
  // The update log panel, opened for a harness id.
  // The About sheet is a dialog to assistive tech and to the keyboard. It had
  // neither: measured in the running console it carried no `role`, no
  // `aria-modal`, and Escape did nothing while focus sat inside it.
  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialogBehaviour(panelRef, { open: isOpen, onClose });
  // The SAME shared store the composer's tab strip and Settings read, so a probe
  // made in either appears here without a reload.
  const { harnesses, isLoading: harnessesLoading } = useHarnesses();
  const versions = useHarnessVersions();
  // The rows name what is on disk NOW. A run that settled while the card was
  // closed — or a probe that answered after the last read — leaves the shared
  // store holding the number the update replaced, and its `loaded` flag makes a
  // remount skip the read. Re-reading on OPEN is what makes "updated" and the
  // version beside it agree; it does not force the registry, so the cheap path.
  const refreshVersions = versions.refresh;
  useEffect(() => {
    if (isOpen) refreshVersions();
  }, [isOpen, refreshVersions]);
  // Which harness's log is open. The run is a background worker and there can be
  // MORE THAN ONE record (one installing, one waiting its turn), so the panel is
  // opened for a harness id and renders THAT harness's record.
  const [logHarness, setLogHarness] = useState<string | null>(null);
  // Which harnesses have a record — installing, waiting, or settled. The run is a
  // BACKGROUND worker, so this hook also ADOPTS runs that are still going when
  // the card opens — a reload no longer loses an update's state.
  const update = useHarnessUpdate(
    (message, ok) => {
      // The hook re-reads the version rows itself once a run settles (the update
      // forgot the cached probe), so what is left here is telling the user what
      // happened. The row will still read the OLD number until the agent is
      // probed again, and saying otherwise would be a claim Kabmo cannot stand
      // behind.
      onToast?.(message, ok ? 'success' : 'error');
    },
    { enabled: isOpen },
  );

  // "What's new" opens the popup, which draws at a higher layer: leaving this
  // dialog mounted would stack two modals over the same subject, and its
  // backdrop would swallow the popup's clicks.
  useKabmoEvent(UPDATE_POPUP_OPEN_EVENT, () => {
    if (isOpen) onClose();
  });

  const presence = usePresence(isOpen, OVERLAY_EXIT_MS);

  // The harness list's own box, so the jump control knows whether anything sits
  // below the fold. It is the card's ONE scroller (see the markup below).
  const listRef = useRef<HTMLDivElement | null>(null);
  const scrollableBelow = useScrollableBelow(listRef, presence.mounted);
  const reducedMotion = usePrefersReducedMotion();

  if (!presence.mounted) return null;

  // The record the open log panel renders. Looked up per harness, so a settled
  // row keeps its log while another harness installs.
  const logJob = logHarness ? update.jobs.find((job) => job.harness === logHarness) ?? null : null;

  // Rendered through a portal, for the reason the update popup is: this dialog
  // is mounted inside whichever sidebar is on screen, and that sidebar is not
  // always laid out — the phone's drawer hides its whole screen with
  // `display: none`, and the desktop panel collapses to `width: 0` with
  // `overflow: hidden`. A `position: fixed` subtree under either one is clipped
  // or has no box at all. That mattered the moment the update popup started
  // handing its run over to this dialog: it opens over the chat, with the drawer
  // closed, and was invisible.
  return createPortal(
    <>
      {/* ONE centered card at both sizes, sized like the composer's model
          picker: the phone gets its own width cap (the popover's 512px) instead
          of the whole screen, and the card is as TALL as its content up to the
          space the safe area leaves — so nothing hides under the status bar or
          the home indicator, and a short card never asks for a scroll.

          Full-bleed on a phone was the bug: `h-full w-full` with no gutters put
          the header at the viewport's top edge, which a `viewport-fit: cover`
          surface draws UNDER the phone's status bar. The scrim's gutter is the
          shared `.modal-safe` rule in `tailwind.css`, the same one every other
          dialog takes. The desktop keeps its FIXED 880px two-column card. */}
      <div
        className={`fixed inset-0 modal-scrim z-50 flex items-center justify-center modal-safe md:backdrop-blur-[2px] ${presence.leaving ? 'presence-leaving pointer-events-none' : 'presence-fade'}`}
        data-presence={presence.leaving ? 'leaving' : 'open'}
        {...(phone ? { 'data-mobile-about': '' } : {})}
        onClick={onClose}
      >
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="About Kabmo"
          tabIndex={-1}
          // A FIXED desktop width, not `w-auto`: the card is sized by its content
          // when auto, so narrowing any one column shrank the whole dialog
          // (measured when the action column went to an icon). 880px is what the
          // two-column table needs with room for the widest agent name.
          //
          // The phone cap is the MODEL PICKER's own width (`MAX_WIDTH`), so the
          // console's two floating cards are one size class; `min(…, 100%)` keeps
          // a 320px phone from overflowing the backdrop padding.
          className={`glass-overlay relative flex max-h-full w-full max-w-[var(--about-card-max)] flex-col overflow-hidden rounded-2xl border border-ink/15 bg-paper text-ink shadow-2xl select-none md:w-[880px] md:max-w-[calc(100vw-3rem)] md:max-h-[92vh] ${presence.leaving ? '' : 'presence-enter'}`}
          style={{ '--about-card-max': `min(${CARD_MAX_WIDTH}px, 100%)` }}
          {...(phone ? { 'data-mobile-about-card': '' } : {})}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Close Button */}
          <button
            onClick={onClose}
            className="absolute right-3 top-3 z-10 rounded-md p-1.5 text-ink/40 transition-colors hover:bg-ink/5 hover:text-ink md:right-4 md:top-4"
            aria-label="Close"
          >
            <X size={18} className="stroke-[2.5]" />
          </button>

          {/* The identity block is OUTSIDE the scroller: a long roster must not
              carry the wordmark, the version lines or the close control off
              screen. Its `pb-4` is the gap the old `mt-5` on the table gave. */}
          <header
            data-about-header=""
            className="flex shrink-0 items-center gap-3 px-5 pb-4 pr-10 pt-5 md:px-6 md:pb-4 md:pr-10 md:pt-6"
          >
            <img src="/icon.svg" alt="Kabmo" width={44} height={44} draggable={false} />
            <div className="min-w-0">
              <h2 className="flex items-center text-lg font-bold tracking-tight">
                <BrandWordmark className="text-lg" />
              </h2>
              {/* Version lines: each circle-i opens the release notes for the
                  version that is RUNNING; the updates section answers what an
                  update would install. */}
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-ink/55">
                <VersionLine
                  label={`Kabmo v${packageJson.version}`}
                  notesLabel="What's new in Kabmo"
                  onNotes={() => setNotesTarget('kabmo')}
                />
                <VersionLine
                  label={`Oh-My-Pi ${updates.info?.omp.current ?? '…'}`}
                  notesLabel="What's new in Oh-My-Pi"
                  onNotes={() => setNotesTarget('omp')}
                />
              </div>
            </div>
          </header>

          {/* The harness list is the card's ONE scroller. The card's identity
              above and the strip below stay put: a fourteen-row roster used
              to scroll the whole body, taking the wordmark, the version lines
              and the footer's links off screen with it.
              `min-h-0` (no `flex-1`) is the shared `Modal` shell's pattern: the
              list takes its content height while the card is short, and is the
              one item that shrinks once `max-h` clamps the card — header and
              footer are `shrink-0`. The list itself has no height cap, so it is
              never a second scroll. */}
          <div className="relative flex min-h-0 flex-col">
            <div
              ref={listRef}
              data-about-list=""
              className="min-h-0 scrollbar-overlay-container px-5 md:px-6"
            >
              <HarnessTable
                harnesses={harnesses}
                versions={versions.rows}
                loading={harnessesLoading}
                onUpdate={update.start}
                jobs={update.jobs}
                onOpenLog={setLogHarness}
                onDismiss={update.dismiss}
                onOpenHarness={(id) => {
                  onClose();
                  // The settings modal is the frame that owns harness pages; the
                  // dispatcher is its opener, so About does not need a reference
                  // to it (and cannot hold a stale one).
                  window.dispatchEvent(new CustomEvent('omp:open-settings', {
                    detail: { category: harnessCategoryFor(id) },
                  }));
                }}
              />
            </div>
            {/* The roster's own edge is the card's edge, and a row cut in half
                there looks like the end of the list. This floats OVER the last
                visible rows only while `useScrollableBelow` says something is
                still hidden; the fade is what keeps the pill legible over a
                row's text and says the content continues under it. */}
            {/* The fade is a theme VARIABLE, not a gradient utility: a utility
                only exists once Tailwind's scanner has seen it, and a dev server
                started before this line served a sheet without it (measured:
                `background-image: none` while the built sheet had the rule). */}
            {scrollableBelow && (
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center pb-2 pt-8"
                style={{ backgroundImage: 'linear-gradient(to top, var(--theme-paper), transparent)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    const list = listRef.current;
                    if (!list) return;
                    list.scrollTo({ top: list.scrollHeight, behavior: reducedMotion ? 'instant' : 'smooth' });
                  }}
                  aria-label="Scroll to the end of the agents list"
                  className="pointer-events-auto flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/20 bg-paper px-3 py-1.5 text-[11px] font-medium text-ink/70 shadow-sm transition-colors hover:border-ink/40 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30"
                >
                  <ArrowDown size={12} aria-hidden="true" />
                  More agents
                </button>
              </div>
            )}
          </div>

          {/* Pinned below the scroller. ONE stacked strip, as it has always
              been: the Kabmo-side update controls, then the project's links
              directly UNDER them. Side by side was tried and is wrong — the
              two are different subjects, and a reader who wants "check for
              updates" should not have to decide which column it lives in. */}
          {/* No `border-t` here: `UpdateSection` already draws `border-y`, and
              two rules 16px apart read as a mistake. */}
          <div className="shrink-0 px-5 pb-5 pt-4 md:px-6 md:pb-6">
            <UpdateSection
              updates={updates}
              onToast={onToast}
              onCheckHarnesses={() => versions.reload(true)}
            />
            <SocialLinks />

            {/* Footer */}
            <p
              data-about-footer=""
              className="mt-6 flex items-center justify-center gap-1.5 border-t border-ink/10 pt-3 text-[11px] font-normal text-ink/50"
            >
              <Heart size={12} className="shrink-0 fill-current text-error-text" aria-hidden="true" />
              Made with love for the community
            </p>
          </div>
        </div>
      </div>
      {/* Sibling of the About backdrop, not a child: an event inside the portal
          would otherwise bubble to that backdrop's `onClick` and close About. */}
      {notesTarget && <NotesDialog target={notesTarget} onClose={() => setNotesTarget(null)} />}
      {/* The log draws ABOVE About and does not replace it — the card it was
          opened from keeps its glanceable state. It is not gated on a run being
          in flight: a finished (or failed) record is what a reader came for, and
          a WAITING one is what says where the queue is. It renders the record of
          the harness whose line was clicked — two runs can exist at once. */}
      {logJob && <UpdateLogDialog job={logJob} onClose={() => setLogHarness(null)} />}
    </>,
    document.body,
  );
}
