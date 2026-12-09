/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The affordance for ⌘/Ctrl + click: the identifier under the pointer is
 * underlined, and with the navigation modifier held the cursor becomes a hand
 * BEFORE the click.
 *
 * The underline is a mark decoration on the NAME's own span, not the whole
 * chain: `models.User` highlights `User` while the pointer is on it, which is
 * the thing the click would resolve. A position inside a comment or a string is
 * not underlined at all — the token tree is checked first, and the same
 * one-line mask the outline uses is the fallback for a language with no mode
 * (PHP). A string that spans lines is caught by the tree whenever a mode is
 * loaded, which is the case for every language this feature resolves except
 * PHP.
 *
 * The cursor is written on the CONTENT element directly: CodeMirror sets
 * `cursor: text` there, and a class toggled on an ancestor would lose to that
 * more specific rule.
 */

import { type Extension, StateEffect, StateField, type EditorState } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';
import { identifierAt } from '@/shared/lib/code/nav/identifier';
import { maskSource, type MaskStyle } from '@/shared/lib/code/outline/rules';
import { SCAN_BY_LANGUAGE } from '@/shared/lib/code/outline/scan';

interface HoverRange {
  from: number;
  to: number;
}

const HOVER_MARK = Decoration.mark({ class: 'cm-nav-hover' });

const setHover = StateEffect.define<HoverRange | null>();

const hoverField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    let next = value.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(setHover)) continue;
      next = effect.value ? Decoration.set([HOVER_MARK.range(effect.value.from, effect.value.to)]) : Decoration.none;
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** Whether the parse tree, or the line fallback, says this is not code. */
function isMasked(state: EditorState, line: { from: number; text: string }, start: number, language: string): boolean {
  // A stream mode's tree is FLAT (one token per range), so `resolveInner` lands
  // on the Document and would call every token code. Iterating the one-column
  // window asks the token that actually covers the character.
  let masked = false;
  syntaxTree(state).iterate({
    from: start,
    to: start + 1,
    enter(node) {
      const name = node.name.toLowerCase();
      if (name.includes('string') || name.includes('comment')) {
        masked = true;
        return false;
      }
      return undefined;
    },
  });
  if (masked) return true;
  const style = (SCAN_BY_LANGUAGE as Record<string, { mask?: string }>)[language]?.mask;
  if (!style || style === 'none' || style === 'raw') return false;
  const column = start - line.from;
  const original = line.text[column];
  if (original === undefined || original === ' ' || original === '\t') return false;
  return maskSource([line.text], style as MaskStyle)[0]?.[column] === ' ';
}

/**
 * The identifier span under `position`, or null when there is nothing to
 * underline. Exported for the test: the decoration and the cursor are two lines
 * on top of this answer.
 */
export function hoverRangeAt(state: EditorState, position: number, language: string): HoverRange | null {
  const line = state.doc.lineAt(position);
  const local = position - line.from;
  const character = line.text[local];
  // A HOVER must be on the word. `identifierAt` accepts one character past it
  // because a CLICK there is unambiguous; using that for the affordance made
  // the underline appear while the pointer was on the space beside a word.
  if (character === undefined || !/[A-Za-z0-9_$]/.test(character)) return null;
  const hit = identifierAt(line.text, local);
  if (!hit) return null;
  const start = line.from + hit.start;
  const end = line.from + hit.end;
  if (isMasked(state, line, start, language)) return null;
  return { from: start, to: end };
}

export function navHoverExtension(language: string): Extension {
  return [
    hoverField,
    ViewPlugin.fromClass(
      class {
        private hovered: HoverRange | null = null;
        private modifier = false;
        private readonly doc: Document;
        private readonly onMove = (event: MouseEvent) => {
          // A drag or a selection gesture is not a hover question.
          if (event.buttons !== 0) return;
          this.modifier = event.metaKey || event.ctrlKey;
          const position = this.view.posAtCoords({ x: event.clientX, y: event.clientY });
          this.setHover(position === null ? null : hoverRangeAt(this.view.state, position, language));
          this.applyCursor();
        };
        private readonly onLeave = () => {
          this.setHover(null);
          this.applyCursor();
        };
        private readonly onKey = (event: KeyboardEvent) => {
          if (event.key !== 'Meta' && event.key !== 'Control') return;
          this.modifier = event.ctrlKey || event.metaKey;
          this.applyCursor();
        };
        private readonly onBlur = () => {
          // The keyup never arrives when the window loses focus with the
          // modifier held; a stale hand cursor is the bug this prevents.
          this.modifier = false;
          this.applyCursor();
        };

        constructor(readonly view: EditorView) {
          this.doc = view.dom.ownerDocument;
          view.contentDOM.addEventListener('mousemove', this.onMove);
          view.contentDOM.addEventListener('mouseleave', this.onLeave);
          this.doc.addEventListener('keydown', this.onKey, true);
          this.doc.addEventListener('keyup', this.onKey, true);
          this.doc.defaultView?.addEventListener('blur', this.onBlur);
        }

        update(update: ViewUpdate): void {
          if (!update.docChanged) return;
          this.setHover(null);
          this.applyCursor();
        }

        destroy(): void {
          this.view.contentDOM.removeEventListener('mousemove', this.onMove);
          this.view.contentDOM.removeEventListener('mouseleave', this.onLeave);
          this.doc.removeEventListener('keydown', this.onKey, true);
          this.doc.removeEventListener('keyup', this.onKey, true);
          this.doc.defaultView?.removeEventListener('blur', this.onBlur);
          this.view.contentDOM.style.cursor = '';
        }

        private setHover(next: HoverRange | null): void {
          const same =
            (this.hovered === null && next === null) ||
            (this.hovered !== null && next !== null && this.hovered.from === next.from && this.hovered.to === next.to);
          if (same) return;
          this.hovered = next;
          this.view.dispatch({ effects: setHover.of(next) });
        }

        private applyCursor(): void {
          this.view.contentDOM.style.cursor = this.modifier && this.hovered ? 'pointer' : '';
        }
      },
    ),
  ];
}
