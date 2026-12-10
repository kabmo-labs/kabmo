/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Making the page's own header act as the desktop window's title bar.
 *
 * Three facts, and the third is why this module is shared by three shells.
 *
 * 1. **The window controls float OVER the content**, because the window is
 *    built with a transparent title bar over a full-size content view. WHICH
 *    EDGE they occupy is the platform's choice, and getting it wrong is a dead
 *    strip of window with no control in it: macOS puts its traffic lights on
 *    the LEFT, so the leftmost ~76px of the page is behind them and a wordmark
 *    drawn at the normal 16px inset sits under the close button.
 *
 *    - Windows is borderless too, but draws nothing over the page: its webview
 *      is an HWND, so a host element cannot be painted on top of it. The page
 *      draws its own minimise / maximise / close instead (`windowControls`), so
 *      the only edge it reserves anything for is the one macOS owns. Linux is
 *      the same: borderless, page-drawn controls, no reserved edge.
 *
 *    The inset is therefore REPORTED by the shell (`trafficLightInset`), and a
 *    shell that reports none gets the caller's own resolved padding.
 *
 * 2. **The drag region is decided by the SHELL, from a selector** — not by CSS.
 *    macOS asks the page whether the press landed on `[data-drag-region]`
 *    (`ShellWindow.sendEvent`); Windows lets WebView2 do the same with
 *    `IsNonClientRegionSupportEnabled`, which is what makes `app-region: drag`
 *    mean the title bar there. The page's only job is to MARK its header.
 *
 * 3. **The inset must survive a page that has not asked yet.** The shells inject
 *    their identity before the first script runs, so the first paint is already
 *    correct; a shell that did not (an older build) leaves this module with no
 *    identity, and the answer is the caller's own padding rather than a guess.
 */

import { isDesktopShell } from '@/client/lib/shell/transport';

/** Width macOS reserves for its traffic lights, plus the gap after them. */
export const TRAFFIC_LIGHT_INSET = '5rem';

/** The shell's own report, or null in a browser (and in an older shell). */
function shellInfo(): {
  platform?: string;
  overlayTitlebar: boolean;
  trafficLightInset?: string;
  windowControls?: boolean;
} | null {
  if (typeof window === 'undefined') return null;
  const injected = window.__kabmoDesktop;
  return injected ?? null;
}

/** True when the shell hid the native title bar and the page draws it. */
export function overlayTitlebar(): boolean {
  if (!isDesktopShell()) return false;
  // The injected identity is authoritative when present: a shell that reports
  // `overlayTitlebar: false` draws its own native bar and the page must not
  // reserve anything for controls it does not have.
  const injected = shellInfo();
  return injected ? injected.overlayTitlebar : true;
}

/**
 * The attribute that marks an element as a window drag handle.
 *
 * `data-drag-region` is read by the macOS shell's own hit test. It is an
 * ATTRIBUTE rather than a class so it cannot be reordered away by a utility
 * class and does not read as styling.
 */
export function dragRegionProps(): Record<string, string> {
  return overlayTitlebar() ? { 'data-drag-region': '' } : {};
}

/**
 * The left inset the first header on the strip must carry.
 *
 * macOS: the traffic lights' width — the caller's own padding would be *inside*
 * them. Windows and Linux: the caller's own padding, because the caption
 * buttons are on the other edge (or drawn by the page) and reserving here would
 * leave a hole. Everywhere else it is what the caller already resolved, which is
 * the PWA's Window Controls Overlay arithmetic (`titlebar-area-x`).
 */
export function titlebarInsetLeft(resolved: string): string {
  if (!overlayTitlebar()) return resolved;
  return shellInfo()?.trafficLightInset ?? resolved;
}

/**
 * The width the shell's controls occupy over the page's LEFT edge, as a CSS
 * length.
 *
 * Different question from `titlebarInsetLeft`, which answers "how far in does
 * this content start": a FLOATING CARD cannot hide its paper and border under
 * the native buttons the way a flat bar's content does, so the stylesheet needs
 * the width itself to move the card. A shell that reports nothing (Windows,
 * Linux, an older macOS build) and a plain browser both fall back to the PWA's
 * own Window Controls Overlay arithmetic, which is `0px` where WCO is inactive.
 */
export function shellTrafficInsetLeft(): string {
  if (!overlayTitlebar()) return 'env(titlebar-area-x, 0px)';
  return shellInfo()?.trafficLightInset ?? 'env(titlebar-area-x, 0px)';
}

/**
 * True when the shell draws its own controls over the page's LEFT edge and
 * therefore reserves that strip (`trafficLightInset`).
 *
 * The width, not the padding, is what the cohort needs: the floating app-name
 * card starts after the controls, and the collapsed rail is narrower than them
 * and cannot carry its toggle there at all (see `railToggleBelongsToTitle`).
 */
export function hasLeftWindowControls(): boolean {
  return overlayTitlebar() && Boolean(shellInfo()?.trafficLightInset);
}

/**
 * The row the shell's native controls are centred in, in CSS pixels from the
 * window's top-left corner.
 *
 * The shell owns the buttons; the PAGE owns the row they belong on. That split
 * is what lets one answer be right in both chrome styles, which the fixed
 * `trafficLightInset` cannot express: the flat bar starts at the window edge and
 * clears the controls with padding, while the floating app-name CARD starts one
 * gutter in and one gutter down (`--float-gutter`, 5px). Measured on the running
 * page at 1280×860 with the shell's `5rem`: flat `(top 0, height 40, right 80)`,
 * floating `(top 5, height 40, right 85)`.
 */
export interface TitlebarSlot {
  /** Distance from the window's top edge to the app-name row. */
  top: number;
  /** The row's height. */
  height: number;
  /**
   * Distance from the window's left edge to where the row's CONTENT starts: the
   * floating card's left edge, or the flat bar's wordmark inset. Centring against
   * this edge is what makes the two margins equal.
   */
  right: number;
}

/**
 * The slot arithmetic, without a DOM — the part a test can pin.
 *
 * Floating uses the app-name CARD's left edge, because the card is the surface
 * the eye reads as "the app name"; its 14px internal padding belongs to the
 * card, not to the gap around the lights. Flat uses the wordmark's content
 * start, because that bar spans the whole column and its left edge is the
 * window's.
 */
export function titlebarSlot(
  floating: boolean,
  bar: { top: number; height: number; left: number },
  contentLeft: number,
): TitlebarSlot {
  return { top: bar.top, height: bar.height, right: floating ? bar.left : contentLeft };
}

/**
 * Report the slot to a macOS shell (`titlebar_metrics`), which centres its
 * traffic lights on it.
 *
 * Called from the left bar whenever the app name is on screen, and again when
 * the chrome style changes. A browser, a phone, Windows/Linux and a macOS shell
 * too old to know the command are all no-ops: the shell keeps its flat default.
 */
export function reportTitlebarSlot(bar: HTMLElement | null, floating: boolean): void {
  if (!bar || !isDesktopShell() || shellInfo()?.platform !== 'macos') return;
  const call = typeof window === 'undefined' ? undefined : window.__kabmoCall;
  if (!call) return;
  const rect = bar.getBoundingClientRect();
  if (rect.height <= 0) return;
  const wordmark = bar.querySelector<HTMLElement>('.left-bar-wordmark');
  const contentLeft = wordmark
    ? wordmark.getBoundingClientRect().left +
      (Number.parseFloat(getComputedStyle(wordmark).paddingLeft) || 0)
    : rect.left;
  void call('titlebar_metrics', { ...titlebarSlot(floating, rect, contentLeft) }).catch(() => undefined);
}

/**
 * Whether a left column closed to its rail hands the expand toggle to the
 * session title bar.
 *
 * The rail is 44px wide and the macOS shell reserves 76px for its traffic
 * lights, so the rail's own bar cannot hold the toggle past them: the button
 * would be drawn UNDER the close/minimise/maximise buttons and be unclickable
 * (reported as "batasi posisi toggle left btn ke posisi app name"). The title
 * row starts at the app-name position, so the way back moves there — the same
 * shape a fully collapsed column already uses.
 *
 * `railOnly` is the caller's answer, because only it knows the column's state:
 * a rail closed with the chat hidden (`chatHidden`) keeps the BAR's toggle —
 * the title row is collapsed with the chat, so a control there would be
 * invisible. A shell with no controls on the left never moves the button, and
 * only the floating chrome can host the move: its bar slot is the one with a
 * height, so the card below keeps its line.
 */
export function railToggleBelongsToTitle(railOnly: boolean): boolean {
  return railOnly && hasLeftWindowControls();
}

/**
 * True when the page must draw the window's own controls.
 *
 * The Windows and Linux shells answer true: both are borderless, and Windows'
 * webview is an HWND that no host element can be drawn over, so the three
 * buttons the macOS shell gets from the system have to come from the page there.
 * Linux COULD draw them (`GtkOverlay` children do receive clicks over a WebView,
 * measured), but the page's set already exists and is tested.
 */
export function drawsWindowControls(): boolean {
  return overlayTitlebar() && shellInfo()?.windowControls === true;
}
