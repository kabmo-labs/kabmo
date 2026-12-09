/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * ⌘/Ctrl + click as a navigation gesture.
 *
 * CodeMirror has no default for it, and the browser's own answer is wrong here:
 * on macOS Ctrl+click IS the secondary click, so the gesture the feature wants
 * also opens the OS context menu. Both handlers therefore claim the event: the
 * mousedown before CodeMirror places a caret, and the contextmenu before WebKit
 * or Chromium draws a menu that has nothing to do with the identifier.
 *
 * The position is converted at the click, never read from the selection: a
 * modified click does not move the caret, so `state.selection` still points at
 * wherever the reader was before.
 */

import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { NavClickRequest } from '@/shared/lib/code/nav/types';

/** A primary-button click with the platform's navigation modifier and nothing else. */
function isNavigationClick(event: MouseEvent): boolean {
  return event.button === 0 && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey;
}

export function navClickExtension(onRequest: (request: NavClickRequest) => void): Extension {
  /**
   * Set only when the mousedown actually opened a menu. The contextmenu that
   * follows a macOS Ctrl+click belongs to that gesture and is swallowed; one
   * that follows a plain right-click (whose own mousedown is not a navigation
   * click) is left to the platform.
   */
  let claimed = false;
  return EditorView.domEventHandlers({
    mousedown(event, view) {
      claimed = false;
      if (!isNavigationClick(event)) return false;
      const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
      if (position === null) return false;
      claimed = true;
      event.preventDefault();
      const line = view.state.doc.lineAt(position);
      onRequest({
        line: line.number,
        column: position - line.from + 1,
        x: event.clientX,
        y: event.clientY,
      });
      return true;
    },
    contextmenu(event) {
      // Ctrl+click on macOS reaches this as a secondary click; the mousedown
      // above already claimed the gesture, so the menu that would otherwise
      // appear belongs to nobody.
      if (!claimed) return false;
      claimed = false;
      if (!event.ctrlKey && !event.metaKey) return false;
      event.preventDefault();
      return true;
    },
  });
}
