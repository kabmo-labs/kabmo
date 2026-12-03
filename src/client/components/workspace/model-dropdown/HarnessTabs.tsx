/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The harness tab strip inside the model dropdown.
 *
 * A TAB, not a second control row: the composer's toolbar is full (model,
 * thinking, access, plan, goal, voice, send) and the harness changes WHAT THE
 * LIST IS, which is what a tab means. `Header.tsx` sits under it because the
 * search field then applies to whichever list the tab selected.
 *
 * The strip only exists while the chat is still choosing its harness: `Panel`
 * draws none once a transcript (or a fork) owns the agent, so no tab has to
 * explain a switch it cannot make.
 *
 * Three rules the markup encodes:
 *
 *  - a harness that cannot run here is DISABLED, never hidden — hiding is what
 *    makes "why is Claude not there" unanswerable;
 *  - the reason is the agent's own words, in `title`, so the hover explains
 *    `mcode login` or `executable not found (command: pi)`;
 *  - a tab is the MARK ONLY. Three to five tabs share one strip, and their names
 *    (`claude`, `deepseek-harness`, `omp (ACP)`) are longer than the marks they
 *    sit beside, so the strip spent its width on words for the same agent the
 *    logo already names. With the label gone the mark is the accessible name:
 *    `aria-label` carries the harness's own label, and `title` still carries the
 *    reason a tab is unavailable.
 */

import type { ComponentChildren } from 'preact';
import { HarnessGlyph, HARNESS_GLYPH_SIZE } from '@/client/components/common/harness-glyph';
import { PICKER_BAND_HEIGHT, PICKER_STRIP_INSET, PICKER_STRIP_SHIFT } from '@/client/components/workspace/model-dropdown/bands';
import type { HarnessSummary } from '@kabmo-labs/kabmo-app-contracts/harness';

interface HarnessTabsProps {
  harnesses: HarnessSummary[];
  /** The harness picked for the chat that has not spawned yet, or null. */
  active: string | null;
  onSelect: (harness: string) => void;
  /** Opens the settings page for a harness that needs install or login. */
  onFix?: (harness: string) => void;
  /**
   * Trailing controls on the strip's own row — the full-screen picker's close
   * button. The strip is the frame's FIRST row, so a control here is what keeps
   * the picker to one chrome band instead of a header plus a strip.
   */
  actions?: ComponentChildren;
}

export interface HarnessBlock {
  /** The agent's own words, or a plain statement that it is missing. */
  reason: string;
  /**
   * The command that would actually fix it, or null.
   *
   * ONLY for a harness that never launched. A PROBE refusal means the binary
   * DID run and answered — measured in the running picker, `codex` was blocked
   * with "Authentication required" and the tab offered
   * `npm i -g @agentclientprotocol/codex-acp`, i.e. told the user to install a
   * program that had just replied. The fix in that case is the agent's own
   * sentence (`Run \`codex login\``), never an install hint.
   */
  fix: string | null;
}

/** What stops a harness running here, and the command that would unblock it. */
export function harnessBlock(summary: HarnessSummary): HarnessBlock | null {
  // A BUILT-IN transport is never blocked, whatever else the row says. `omp`
  // over RPC is the path this app IS: it has no agent to spawn and no launch
  // command, so a probe of it can only report "no launch command is configured"
  // — and that record used to paint a ⚠ over the DEFAULT tab and DISABLE it, so
  // the harness every session actually runs on could not be selected (measured).
  if (summary.builtIn) return null;
  if (!summary.canLaunch) {
    return { reason: summary.unavailable ?? 'Not installed', fix: summary.install ?? null };
  }
  const blocked = summary.probe?.capabilities.blocked;
  return blocked ? { reason: blocked, fix: null } : null;
}

/** Why a tab cannot be picked, in the agent's own words, or null when it can. */
export function harnessBlockedReason(summary: HarnessSummary): string | null {
  return harnessBlock(summary)?.reason ?? null;
}

export interface HarnessTabState {
  /** What stops the harness running here, or null. */
  block: HarnessBlock | null;
}

/**
 * The one sentence a tab says when the pointer rests on it.
 *
 * A reason, not a restatement of the name: the mark IS the name now, so a
 * tooltip that only echoed the label would spend the one available sentence
 * answering a question the icon already answered. Three cases, in this order:
 *
 *  1. **cannot run here** → the agent's own words (`Authentication required:
 *     Run \`codex login\``), plus an install command ONLY when the binary never
 *     launched (see `HarnessBlock.fix`);
 *  2. otherwise the probe's identity (`claude · 2.0.1`), which is the question
 *     a pointer rests on an available tab to ask;
 *  3. no probe yet → the label, never a fabricated build string.
 */
export function harnessTabTitle(summary: HarnessSummary, state: HarnessTabState): string {
  if (state.block) {
    return `${summary.label}: ${state.block.reason}${state.block.fix ? ` — install: ${state.block.fix}` : ''}`;
  }
  if (summary.probe) {
    const build = `${summary.probe.capabilities.agentName ?? ''} ${summary.probe.capabilities.agentVersion ?? ''}`.trim();
    if (build) return `${summary.label} · ${build}`;
  }
  return summary.label;
}

/**
 * Whether `harnessTabTitle` said something BEYOND the tab's own name.
 *
 * Only an extra sentence belongs in `aria-description`/`title`: a tab whose title
 * is just its label (an unprobed but usable harness) already carries that word as
 * its accessible name, and repeating it makes a screen reader say "claude,
 * claude, tab".
 */
export function harnessTabReason(summary: HarnessSummary, title: string): string | null {
  return title === summary.label ? null : title;
}

/**
 * The tone a tab paints: which one is current, and what a press would do.
 *
 * A press always does something, so every state keeps the pointer cursor:
 * a blocked tab opens THAT agent's settings page (where a login or an install
 * is fixed), the current one is already selected, and the rest switch the pick.
 * `cursor-help` (an earlier value) is drawn on macOS as a question mark, which
 * read as a stray icon over an icon-only tab.
 *
 * The active fill is the app's selected-chip tint (`bg-ink/10`, the same family
 * `TabChip` uses), NOT `bg-paper`: the strip is a translucent band over the
 * popover, so a paper fill and the popover behind it differ by ~2% in the light
 * theme and the selected tab read as an unselected one. The bar is drawn as a
 * real element rather than `shadow-[inset_…]` because the arbitrary shadow
 * resolved to the transparent default in a WebKit build (measured: `--tw-shadow`
 * stayed `0 0 #0000`), leaving no indicator at all.
 */
function tabTone(isActive: boolean, blocked: boolean): string {
  if (isActive) return 'bg-ink/10 text-ink cursor-pointer';
  return blocked
    ? 'text-ink/35 cursor-pointer'
    : 'text-ink/65 hover:bg-ink/5 hover:text-ink cursor-pointer';
}

export function HarnessTabs({ harnesses, active, onSelect, onFix, actions }: HarnessTabsProps) {
  if (harnesses.length === 0) return null;
  return (
    <div
      // `flex-none` is load-bearing: the panel is a flex COLUMN with a measured
      // max height, so without it this strip was the first child to shrink and
      // collapsed to 5px — the tabs were in the DOM and painted 1px tall
      // (measured: `elementFromPoint` on the first tab answered the row BELOW
      // it). The list scrolls inside itself; the strip must not.
      className={`relative flex-none ${PICKER_BAND_HEIGHT} ${PICKER_STRIP_SHIFT} flex items-stretch bg-canvas/40`}
    >
      <div
        // Horizontal scroll ONLY. `overflow-x-auto` computes `overflow-y` to
        // `auto` too, and `.scrollbar-overlay-container` (which the strip used
        // to carry) states the same axis — so on a browser whose styled 8px
        // scrollbar takes layout space, the track cut the 48px band's content
        // box to 40px while a coarse tab stays 44px: 4px of vertical overflow,
        // measured, and a vertical bar over the harness marks. `no-scrollbar`
        // keeps the horizontal track out of layout entirely (the same choice
        // `TabStrip` makes), and `overflow-y-hidden` keeps a vertical gesture
        // going to the model list instead of this strip.
        className={`no-scrollbar flex min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto overflow-y-hidden ${PICKER_STRIP_INSET} pr-1`}
        role="tablist"
        aria-label="Harness"
        // The one surface where a harness HUE is not decoration: with no label in
        // the tab, colour is the only thing separating `omp` (RPC) from `omp`
        // (ACP), so `icon-paint-css.ts` keeps these two marks painted even in
        // monochrome mode. The attribute is that rule's scope.
        data-harness-tabs=""
      >
      {harnesses.map((summary) => {
        const state: HarnessTabState = {
          block: harnessBlock(summary),
        };
        const { block } = state;
        const isActive = summary.id === active;
        // NOT the native `disabled`. Measured in Chromium: a `<button disabled>`
        // never shows its `title` (so the reason was unreachable — the one thing
        // a blocked tab exists to explain), and a press on it never reaches
        // `onClick` (so `onFix` — "open the settings that fix this" — could not
        // fire either; measured, `elementFromPoint` on the tab answered the tab
        // itself and the handler ran 0 times).
        //
        // `aria-disabled` states the same thing to assistive tech without
        // removing the element from the pointer. A blocked tab therefore stays
        // pressable and pressing it opens the fix.
        const unavailable = Boolean(block);
        // One sentence, used by BOTH the pointer and assistive tech — so the two
        // can never say different things about the same tab.
        const title = harnessTabTitle(summary, state);
        const reason = harnessTabReason(summary, title);
        return (
          <button
            key={summary.id}
            type="button"
            role="tab"
            // The NAME, because the mark is now the whole control: a `<button>`
            // whose only child is a decorative svg would be announced with no
            // name at all.
            aria-label={summary.label}
            aria-selected={isActive}
            aria-disabled={unavailable}
            // The same sentence for the keyboard/assistive path. `title` is a
            // POINTER affordance (and, on a `disabled` element, none at all —
            // the measured reason this tab stopped using it); an `aria-disabled`
            // tab is still focusable, so a screen reader would otherwise hear
            // "claude, tab, dimmed" with no reason attached. The NAME stays the
            // label: a reason in the name would make the tab unaddressable by
            // the word the user is thinking of.
            aria-description={reason ?? undefined}
            title={title}
            onClick={() => {
              if (block) {
                onFix?.(summary.id);
                return;
              }
              onSelect(summary.id);
            }}
            // `relative` for the active bar and the ⚠ badge, `p-1.5` so the
            // strip stays compact: the tab is the mark ALONE, so the padding is
            // the whole frame. `tap-chip` still raises it to 44px on a coarse
            // pointer, which is what keeps an icon-only tab pressable on a phone.
            className={`tap-chip relative flex shrink-0 items-center justify-center rounded-t p-1.5 transition-colors ${tabTone(isActive, Boolean(block))}`}
          >
            {/* The selected tab's bar. A real element, not a box-shadow: see
                `tabTone` for the measured reason the shadow never painted. */}
            {isActive && (
              <span aria-hidden="true" className="absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-ink" />
            )}
            {/* `inherit`, because the button's colour is now the only thing that
                says active / muted: the mark used to be one of two children and
                its own `text-ink/55` was the default it shared with every row.
                A BLOCKED harness is additionally dimmed by OPACITY rather than
                by a colour, so the signal survives the colour mode — there the
                paint rule sets a brand hue that no `text-ink/35` can outrank,
                and an unavailable agent would have looked exactly as ready as
                the one beside it.

                `decorative` is load-bearing: the component's own
                `title="Session runs on claude"` sits INSIDE this button, and a
                nested `title` is the one the browser shows — measured, hovering
                a tab announced the generic sentence and never the explanation
                one level up. */}
            <HarnessGlyph
              harness={summary.id}
              size={HARNESS_GLYPH_SIZE.compact}
              inherit
              decorative
              className={block ? 'opacity-40' : ''}
            />
            {block && (
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -top-0.5 text-[9px] leading-none text-ink/40"
              >
                ⚠
              </span>
            )}
          </button>
        );
      })}
      </div>

      {/* The frame's trailing controls, on the strip's own row. `flex-none` so a
          strip full of tabs never scrolls the close button away, and
          `titlebar-no-drag` because the row above it is the window's handle in a
          native shell. */}
      {actions ? (
        <div className="flex flex-none items-center gap-0.5 px-1.5 titlebar-no-drag">
          {actions}
        </div>
      ) : null}
      {/* The strip's bottom rule is DRAWN, not a border: the phone's 36px close
          plate must fit the band's content box exactly, and `border-b` inside
          `h-9` leaves it 35px and pushes the control half a pixel off the
          frame's top edge (measured y = -0.5). */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-ink/10"
      />
    </div>
  );
}
