/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The three per-view extensions the surface reconfigures, and the comment
 * tokens the commands read.
 *
 * They are apart from the full extension stack because they are the only parts
 * a compartment swaps while a document is open: word wrap, read-only and the
 * indentation unit. `documents.ts` needs exactly these, and importing the whole
 * stack to reach them is how a module ends up with two owners.
 */

import { EditorState, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { indentUnit } from '@codemirror/language';
import { commentSyntaxFor } from '@/shared/lib/code/editor/comment-syntax';

/**
 * The indentation facets, in one extension.
 *
 * `indentUnit` is what a LEVEL is; `EditorState.tabSize` is what a literal TAB
 * character counts as. They travel together because a tab-indented setting makes
 * them the same number (one tab per level), and a reconfigure of one without the
 * other would measure a level wrong.
 */
export function indentExtension(indentUnitText: string): Extension {
  return [indentUnit.of(indentUnitText), EditorState.tabSize.of(indentUnitText === '\t' ? 1 : indentUnitText.length)];
}

/** Wrap on: CM6 wraps the content box; the panel no longer measures anything. */
export function wrapExtension(wordWrap: boolean): Extension {
  return wordWrap ? EditorView.lineWrapping : [];
}

/** Both halves of read-only, or nothing for an editable surface. */
export function readOnlyExtension(readOnly: boolean): Extension {
  return readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : [];
}

/** The comment tokens `toggleComment` reads out of `languageData`. */
export function commentTokens(language: string): { line?: string; block?: { open: string; close: string } } {
  const syntax = commentSyntaxFor(language);
  if ('line' in syntax) return { line: syntax.line };
  return { block: { open: syntax.block[0], close: syntax.block[1] } };
}
