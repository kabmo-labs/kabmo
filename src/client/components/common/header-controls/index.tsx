import { PanelRight } from 'lucide-preact';
import { PWAInstallButton } from '@/client/components/common/PWAInstallButton';
import { ReloadPageButton } from '@/client/components/common/ReloadPageButton';
import { SignOutButton } from '@/client/components/common/SignOutButton';
import { ContextUsageButton } from '@/client/components/common/context-usage-button';
import { HeaderPanelButtons } from '@/client/components/common/header-panel-buttons';
import { ServerControl } from '@/client/components/common/server-control';
import type { HeaderEntries } from '@/client/components/common/header-panel-buttons/entries';
import { HeaderMoreMenu } from '@/client/components/common/header-controls/MoreMenu';
import { WindowControls } from '@/client/components/common/window-controls';
import { drawsWindowControls } from '@/client/lib/desktop/titlebar';
import { useAuthEnabled, useAuthState } from '@/client/hooks/ui/auth';
import { useViewportAtLeast } from '@/client/hooks/ui/media-query';
import { CONTROL_BOX, CONTROL_GLYPH_PX, CONTROL_ROW_GAP } from '@/client/lib/ui/control-plate';
import { NAVBAR_CONTROL, navbarPluginControlId, type NavbarControlId } from '@/client/hooks/ui/navbar-controls';
import { withChord } from '@/client/lib/ui/with-chord';

export type HeaderLayout = 'desktop' | 'mobile';

/**
 * The narrowest phone header that still holds every control in the row.
 *
 * Measured against the real header, with a long session title so the picker is
 * at its 150px cap and cannot absorb the difference:
 *
 * - open instance, reload in the row: the picker reaches 150px at **400px**;
 * - with a UI password, reload + lock: at **436px**.
 *
 * Below those the picker would start truncating the session title to pay for a
 * control that is pressed once a session, so those two move into `⋯` instead.
 * A wider phone or a rotated one gets them back — the fold is not a device
 * class, it is the width at which the row stops fitting.
 */
const MOBILE_FULL_ROW_PX = { without: 400, withSignOut: 436 } as const;

export interface HeaderControlsProps {
  layout: HeaderLayout;
  sessionId: string | null;
  /**
   * The right side is on screen. On the desktop this is the editor column, the
   * right panel and their rail together — one toggle, because a control that
   * put away only the panel left the rail and the editor column standing. On a
   * phone it is the right sidebar.
   */
  showRightPanel: boolean;
  onToggleRightPanel: () => void;
  /**
   * The plugin entries resolved by the surface that draws this cluster.
   *
   * Required, and resolved by the CALLER's `useHeaderEntries`, because the
   * same answer decides two things: what stands in the row and what the
   * surface's visibility menu lists. Resolving it here as well was a second
   * media query and a second registry read for one row.
   */
  entries: HeaderEntries;
  /**
   * Control ids the user switched off in the header's visibility menu.
   *
   * Both layouts pass it: the phone opens the same menu on a long press, so a
   * control hidden on the desktop is hidden there too — and the menu keeps its
   * row on both, which is the way back.
   */
  hidden?: string[];
  /**
   * Spend the row's whole width instead of hugging one edge: readouts and
   * selectors lead on the LEFT, page actions trail on the RIGHT. The desktop
   * controls bar passes it (its card spans the right column, so it has two
   * edges); the phone's cluster is already the header's right side and keeps
   * the single row.
   */
  split?: boolean;
}

/**
 * The hit area each layout gives an icon-only control: the shared control box,
 * plus this row's own colours.
 *
 * The box and the row's gap live in `lib/ui/control-plate.ts` because the
 * sidebar's action row states the same density and the two drifted — the phone
 * header drew 44px boxes 4px apart while the drawer drew 36px 2px apart, so the
 * header's glyphs sat 48px apart against the drawer's 38px. The header is a
 * dense chrome row, not a page of standalone controls, which is why it takes
 * the row density rather than `.tap-target`'s standalone 44px floor.
 */
const ICON_BUTTON_CLASS: Record<HeaderLayout, string> = {
  desktop: `${CONTROL_BOX.desktop} rounded hover:bg-ink/10 transition-colors text-ink/60 hover:text-ink cursor-pointer`,
  mobile: `${CONTROL_BOX.mobile} rounded-lg hover:bg-ink/5 active:bg-ink/10 text-ink transition-colors cursor-pointer`,
};

const ICON_SIZE: Record<HeaderLayout, number> = CONTROL_GLYPH_PX;

/**
 * Every control the top navbar draws, and the order each surface states.
 *
 * The two headers are separate components (a phone's title area and a desktop
 * titlebar have nothing in common), so the ORDER used to be written twice and
 * drifted. It is stated here once, and each layout passes only what it has.
 *
 * The phone draws ONE row, because its cluster IS the header's right side:
 *
 *   1. Install (PWA)            — desktop only
 *   2. Plugin header slots
 *   3. Reload page              — desktop; behind `⋯` on a phone
 *   4. Context usage
 *   5. Sign out (the lock)      — desktop; behind `⋯` on a phone
 *   6. Right side               — the editor column, the right panel and their
 *                                 rail, as ONE toggle; the editor column's own
 *                                 switch lives on the panel's corner instead
 *   7. More actions (`⋯`)       — phone only, in the slot the two moved controls
 *                                 left behind
 *
 * The desktop controls bar has TWO edges — its card spans the right column —
 * so `split` spends the width between them instead of hugging the right one:
 *
 *   LEFT, readouts and selectors — context usage → plugin slots → install
 *   RIGHT, page actions          — server selector → reload → sign out →
 *                                  right-side toggle → page-drawn window controls
 *
 * The right-side toggle is the last app control, so it keeps the activity
 * rail's axis. The Windows/Linux caption cluster follows it because those
 * buttons must stay the window's outermost controls; macOS draws none.
 *
 * The dev-only layout switch sits AFTER that list: it is not part of the
 * product's navbar and must not push a listed control out of the agreed order.
 *
 * ## Why a narrow phone folds two of them into a menu
 *
 * The row is 320–412px wide and already shares it with the wordmark, the slash
 * and the session title — the only functional thing in the left group. Reload
 * and sign-out are rare (a reload is Cmd/Ctrl+R; a sign-out happens once a
 * session), while context and the right panel are read and pressed mid-turn.
 * Measured with a UI password set and all four standing in the row, the title
 * got 89px at 390 and 19px at 320 — one letter and an ellipsis.
 *
 * The fold is therefore a WIDTH, not a layout: `MOBILE_FULL_ROW_PX` is the
 * narrowest header that still fits every control beside a full 150px picker,
 * and above it the phone draws the same row the desktop does. Nothing is
 * permanently unreachable, and nothing is hidden at a width that can hold it.
 */
export function HeaderControls({
  layout,
  sessionId,
  showRightPanel,
  onToggleRightPanel,
  entries,
  hidden = [],
  split = false,
}: HeaderControlsProps) {
  const iconClass = ICON_BUTTON_CLASS[layout];
  const size = ICON_SIZE[layout];
  const isHidden = (id: NavbarControlId) => hidden.includes(id);
  // A plugin entry is a control like any other: its menu id is
  // `plugin:<pluginId>`, so the set the menu wrote is the set that removes it
  // from the row AND from the `⋯` menu a narrow phone folds it into.
  const isPluginHidden = (pluginId: string) => hidden.includes(navbarPluginControlId(pluginId));
  const inlineEntries = entries.inline.filter((entry) => !isPluginHidden(entry.pluginId));
  const foldedEntries = entries.folded.filter((entry) => !isPluginHidden(entry.pluginId));
  const authEnabled = useAuthEnabled();
  const authState = useAuthState();
  const signOutShown = authEnabled && authState !== 'required';
  // Called unconditionally: a hook inside the ternary below would run in a
  // different order on the two layouts.
  const wideRow = useViewportAtLeast(signOutShown ? MOBILE_FULL_ROW_PX.withSignOut : MOBILE_FULL_ROW_PX.without);
  const wideEnoughForAll = layout === 'desktop' || wideRow;
  // A phone folds the two rare controls only while the row cannot hold them.
  const folded = layout === 'mobile' && !wideEnoughForAll;
  // The `⋯` trigger is drawn only while it has a row to offer: with both
  // folded controls switched off and no plugin entry folded, an empty menu is
  // a button that opens nothing.
  const moreRows =
    (folded && (!isHidden(NAVBAR_CONTROL.reload) || (signOutShown && !isHidden(NAVBAR_CONTROL.signout)))) ||
    foldedEntries.length > 0;

  const installShown = layout === 'desktop' && !isHidden(NAVBAR_CONTROL.install);
  const reloadShown = (layout === 'desktop' || !folded) && !isHidden(NAVBAR_CONTROL.reload);
  const contextShown = !isHidden(NAVBAR_CONTROL.context);
  const signOutInRow = (layout === 'desktop' || !folded) && !isHidden(NAVBAR_CONTROL.signout) && signOutShown;
  const rightPanelShown = !isHidden(NAVBAR_CONTROL.rightPanel);

  const install = installShown ? <PWAInstallButton /> : null;
  const plugins = <HeaderPanelButtons layout={layout} entries={inlineEntries} />;
  const reload = reloadShown ? <ReloadPageButton size={size} className={iconClass} /> : null;
  const context = contextShown ? <ContextUsageButton sessionId={sessionId} layout={layout} /> : null;
  const signout = signOutInRow ? <SignOutButton size={size} className={iconClass} /> : null;
  const rightPanel = rightPanelShown ? (layout === 'mobile' ? (
    <button
      type="button"
      onClick={onToggleRightPanel}
      className={iconClass}
      title="Right Panel"
      aria-label="Open Right Panel"
    >
      <PanelRight size={size} strokeWidth={1.8} />
    </button>
  ) : (
    <button
      type="button"
      onClick={onToggleRightPanel}
      className={`${iconClass} ${showRightPanel ? 'text-ink' : 'text-ink/40'}`}
      title={withChord('toggleRightPanel', 'Toggle Right Side')}
      aria-label={withChord('toggleRightPanel', 'Toggle Right Side')}
      aria-pressed={showRightPanel}
    >
      <PanelRight size={size} />
    </button>
  )) : null;
  const more = moreRows ? <HeaderMoreMenu entries={foldedEntries} hidden={hidden} /> : null;
  // The Windows and Linux shells draw no caption buttons of their own — their
  // webview is the whole window — so the PAGE owns minimise, maximise and
  // close. This lives in the shared cluster rather than in the desktop navbar
  // for a measured reason: a desktop shell window can be NARROWER than the
  // layout breakpoint (`App` switches to the mobile layout below 768px, and all
  // three shells allow a 720px window), and the phone header drew no window
  // controls at all. A user who shrank the window lost close/minimise/maximise
  // entirely, with no title bar behind them to fall back on. macOS never
  // reaches this branch: its traffic lights are the system's, so
  // `drawsWindowControls` is false.
  const windowControls = drawsWindowControls() ? <WindowControls /> : null;

  if (split && layout === 'desktop') {
    return (
      // `titlebar-no-drag` belongs HERE, on the cluster's own root, not on each
      // call site. `app-region` INHERITS (WebView2's own spec says so, and
      // Chromium 152 began enforcing it), so a header that marks itself a drag
      // region makes every descendant a drag handle unless something below it
      // says otherwise — a control inside one is unclickable, silently. Stating
      // it on the cluster is what makes the next layout that draws it correct
      // by construction.
      <div className={`flex w-full items-center justify-between ${CONTROL_ROW_GAP} titlebar-no-drag`}>
        <div className={`flex items-center ${CONTROL_ROW_GAP}`}>
          {context}
          {plugins}
          {install}
        </div>
        <div className={`flex items-center ${CONTROL_ROW_GAP}`}>
          <ServerControl variant="nav" />
          {reload}
          {signout}
          {rightPanel}
          {more}
          {windowControls}
        </div>
      </div>
    );
  }

  return (
    <div className={`flex items-center ${CONTROL_ROW_GAP} titlebar-no-drag`}>
      {install}
      {plugins}
      {/* The cluster's ORDER is fixed; what changes on a narrow phone is that
          reload and sign-out move behind `⋯`, which sits in the slot they
          left. Nothing is hidden at a width that can hold it: measured, the
          row fits every control at 400px open and 436px with the lock. */}
      {reload}
      {context}
      {signout}
      {rightPanel}
      {more}
      {windowControls}
    </div>
  );
}
