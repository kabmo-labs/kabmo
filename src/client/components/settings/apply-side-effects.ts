/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The visual side-effects of a settings edit, applied the moment the value
 * moves.
 *
 * Every one of these settings changes something ALREADY ON SCREEN, and
 * `appSettings` is a boot-time prop the open surfaces only see again after a
 * reload — so the modal has to announce the change, and each consumer
 * subscribes (`useSidebarStyle`, `useToolRenderMode`, `useEditorFont`, …).
 *
 * It lives here rather than inside the modal for two reasons: the modal sits at
 * the repo's 350-line ceiling, and this is a table of "value moved → announce",
 * which has nothing to do with the modal's own job (reading a category,
 * dispatching a write). Adding the sidebar style to a chain of `if`s in the
 * component pushed it over.
 *
 * Two rules, both load-bearing:
 *
 * - **Announce only what moved.** A re-render from an unrelated setting must
 *   not churn every editor's font stack or every timeline's renderer.
 * - **The theme is not an announcement.** It is written to `<html>` through
 *   `applyDocumentTheme`, the one writer, because consumers that cannot read
 *   CSS (the mermaid hydrator) learn about a palette from its event.
 */

import type { SettingsState } from '@/shared/types';
import { applyDocumentTheme } from '@/client/hooks/ui/theme';
import { registerCustomThemes } from '@/shared/lib/theme/catalog';
import { sanitizeCustomThemes } from '@/shared/lib/theme/custom';
import { applyChatWidthMode } from '@/client/hooks/chat/timeline/width-mode';
import { applyToolRenderMode } from '@/client/hooks/chat/timeline/tool-render-mode';
import { applyShowChangedFiles } from '@/client/hooks/chat/timeline/changed-files-setting';
import { applySidebarStyle } from '@/client/hooks/workspace/sidebar-style';
import { applySessionListLimit } from '@/client/hooks/workspace/session-list-limit';
import { applyPanelNav } from '@/client/hooks/workspace/panel-nav';
import { applyMobilePanelNav } from '@/client/hooks/workspace/mobile-panel-nav';
import { applyRightSideHiddenScope } from '@/client/hooks/workspace/right-side';
import { revealLeftDock } from '@/client/hooks/workspace/left-dock';
import { applyComposerStyle } from '@/client/hooks/chat/composer/style';
import { applySurfaceStyle } from '@/client/hooks/ui/surface-style';
import { applyBorderStyle } from '@/client/hooks/ui/border-style';
import { applyChromeStyle } from '@/client/hooks/ui/chrome-style';
import { applyMobileChromeStyle } from '@/client/hooks/ui/mobile-chrome-style';
import { applyIconStyle } from '@/client/hooks/ui/icon-style';
import { EDITOR_FONT_CHANGED_EVENT } from '@/client/hooks/editor/font';
import { EDITOR_THEME_CHANGED_EVENT } from '@/client/hooks/editor/theme';
import { applyDictationConfig } from '@/client/hooks/chat/composer/dictation-settings';
import { applyDocumentLocale } from '@/client/hooks/ui/locale';

/**
 * Apply `next` on top of `previous`.
 *
 * `previous` is the snapshot the modal held before the edit, so a caller that
 * passes the same object twice announces nothing — which is what makes an
 * unrelated toggle free.
 */
export function applySettingsSideEffects(previous: SettingsState, next: SettingsState): void {
  // The table the resolver reads moves before the theme is applied: saving a
  // custom palette and selecting it in one update must resolve the new colours,
  // not the previous version (or the default).
  if (next.customThemes !== previous.customThemes) {
    registerCustomThemes(sanitizeCustomThemes(next.customThemes));
  }
  if (typeof document !== 'undefined' && next.theme) {
    applyDocumentTheme(next.theme);
  }

  // The editor font is visual, so an open editor has to hear about the change
  // now. Announced only when the value actually moved, so a re-render of an
  // unrelated setting does not churn every editor's stack.
  if (typeof window !== 'undefined' && next.editorFont !== previous.editorFont) {
    window.dispatchEvent(new CustomEvent(EDITOR_FONT_CHANGED_EVENT, { detail: next.editorFont }));
  }

  // Same rule for the editor's colour theme: it is visual, and every open
  // editor subscribes rather than reading the boot-time `appSettings`.
  if (typeof window !== 'undefined' && next.editorTheme !== previous.editorTheme) {
    window.dispatchEvent(new CustomEvent(EDITOR_THEME_CHANGED_EVENT, { detail: next.editorTheme }));
  }

  // The chat column's width is an attribute on `<html>` that CSS reads, so it
  // applies the moment the choice is made.
  // The number travels with the mode: a `custom` mode without its width would
  // draw at the clamp floor, and the stored width changes only through a drag
  // (which applies itself), never through this modal.
  if (next.chatWidthMode !== previous.chatWidthMode) {
    applyChatWidthMode(next.chatWidthMode, next.chatColumnWidth);
  }

  // The tool-render style picks a Preact renderer, so the open timeline has to
  // hear about the change now.
  if (next.toolRenderStyle !== previous.toolRenderStyle) {
    applyToolRenderMode(next.toolRenderStyle);
  }

  // The changed-files list is a Preact subtree above each run footer, so the
  // open timeline has to hear about the change now.
  if (next.showChangedFiles !== previous.showChangedFiles) {
    applyShowChangedFiles(next.showChangedFiles);
  }

  // The sidebar style picks a Preact tree for the whole left column, and the
  // sidebar is visible BEHIND this modal — so this is the one setting whose
  // effect the user watches happen.
  if (next.sidebarStyle !== previous.sidebarStyle) {
    applySidebarStyle(next.sidebarStyle);
  }

  // The page size is a count the open list is currently drawing, so a saved
  // value has to reach the sidebars without a reload.
  if (next.sidebarSessionLimit !== previous.sidebarSessionLimit) {
    applySessionListLimit(next.sidebarSessionLimit);
  }

  // A panel column's navigation picks a Preact tree over one column, and both
  // columns are visible behind this modal — so a change repaints on the click.
  // Each side is announced separately: one value must not re-mount the other
  // column's tree, which would lose whatever the user has open in it.
  if (next.leftPanelNav !== previous.leftPanelNav) {
    applyPanelNav('left', next.leftPanelNav);
  }
  if (next.rightPanelNav !== previous.rightPanelNav) {
    applyPanelNav('right', next.rightPanelNav);
  }
  // The phone's drawers are their own screens and may not be mounted behind the
  // modal, so this event is what keeps a mounted one honest. Each side is
  // announced separately, like the desktop columns above: one drawer's change
  // must not re-mount the other's tree.
  if (next.mobileLeftPanelNav !== previous.mobileLeftPanelNav) {
    applyMobilePanelNav('left', next.mobileLeftPanelNav);
    // The left drawer only HAS a strip while the rail is on, so choosing the
    // tab style with the rail off would draw nothing at all — a card marked
    // "active" over a drawer that never changes. Same coupling the placement
    // store already applies when a panel is dropped on the dock.
    if (next.mobileLeftPanelNav === 'tabs') revealLeftDock();
  }
  if (next.mobileRightPanelNav !== previous.mobileRightPanelNav) {
    applyMobilePanelNav('right', next.mobileRightPanelNav);
  }

  // The right side is visible behind this modal, and the scope decides which
  // stored slot it reads — so the mounted layout has to switch slots on the
  // click rather than on the next reload.
  if (next.rightSideHiddenScope !== previous.rightSideHiddenScope) {
    applyRightSideHiddenScope(next.rightSideHiddenScope);
  }

  // The composer style reorders the card's rows. The composer is NOT visible
  // behind the settings modal, so this only has to keep the next render
  // honest — but it is announced the same way, because the timeline is a
  // separate subtree that never re-reads `appSettings`.
  if (next.composerStyle !== previous.composerStyle) {
    applyComposerStyle(next.composerStyle);
  }

  // The surface material, the hairline set and the brand-mark paint are
  // CSS-only: one attribute each on `<html>`, which every rule already keys on.
  // Written here so the panels BEHIND the modal repaint on the click — this is
  // the one settings card whose effect the user watches happen — and so the
  // next render cannot show a style the document does not carry.
  if (next.surfaceStyle !== previous.surfaceStyle) {
    applySurfaceStyle(next.surfaceStyle);
  }

  if (next.borderStyle !== previous.borderStyle) {
    applyBorderStyle(next.borderStyle);
  }

  if (next.chromeStyle !== previous.chromeStyle) {
    applyChromeStyle(next.chromeStyle);
  }

  if (next.mobileChromeStyle !== previous.mobileChromeStyle) {
    applyMobileChromeStyle(next.mobileChromeStyle);
  }

  if (next.iconStyle !== previous.iconStyle) {
    applyIconStyle(next.iconStyle);
  }

  // The composer reads the dictation preference through a live hook, and it is a
  // separate subtree from this modal — so the engine/language the mic will use
  // is announced rather than left to the next mount.
  if (next.dictation !== previous.dictation) {
    applyDictationConfig(next.dictation);
  }

  // The locale is an attribute on `<html>` and an event; translated labels in
  // open surfaces subscribe so the click repaints without a reload.
  if (next.uiLocale !== previous.uiLocale) {
    applyDocumentLocale(next.uiLocale);
  }
}
