/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which VIEWER a file gets, derived from its path alone.
 *
 * Separate from `file-kind` on purpose: that module answers "can the editor
 * open this at all?" (text, image, binary, too large) and is the gate the
 * server routes apply. This one answers "and which surface draws it?", which
 * only the client asks. Keeping them apart means the read route never has to
 * know that a `.csv` is rendered as a grid, and the grid never has to know how
 * a file was classified.
 *
 * Every table here is data with a rule that reads it, never a chain of `if`s at
 * a call site: a new viewer is a row, and the three surfaces that dispatch on
 * the answer (the desktop pane, the phone's full-screen editor, the toolbar's
 * eye button) all read the same tables, so they cannot disagree about which
 * file has a rendered form.
 */

import { getAudioMimeType, getFileExtension, getImageMimeType, getVideoMimeType } from '@kabmo-labs/kabmo-fs/media/mime';

/**
 * The surface that draws a file.
 *
 * `code` is the fallback: the syntax-highlighted text surface, which is what
 * every unrecognised extension gets.
 */
export type ViewerKind =
  | 'code'
  | 'markdown'
  | 'html'
  | 'svg'
  | 'csv'
  | 'image'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'docx'
  | 'spreadsheet'
  | 'drawio';

/** Word-processing documents mammoth reads. */
const DOCX_EXTENSIONS: Record<string, true> = { docx: true };

/**
 * Workbooks the sheet viewer reads. `.xls` is the legacy OLE2/BIFF format and
 * `.xlsx`/`.xlsm` are the ZIP-based OOXML ones; SheetJS reads all three, which
 * is why the viewer claims the legacy extension too.
 */
const SHEET_EXTENSIONS: Record<string, true> = { xls: true, xlsx: true, xlsm: true };

/** Delimited text rendered as a grid. */
const CSV_EXTENSIONS: Record<string, true> = { csv: true, tsv: true };

/** Markdown, whose preview is the rendered document. */
const MARKDOWN_EXTENSIONS: Record<string, true> = { md: true, markdown: true, mdx: true };

/** Web pages, whose preview is the document the browser draws. */
const HTML_EXTENSIONS: Record<string, true> = { html: true, htm: true };

/**
 * drawio diagrams. `.dio` is the same format under the older extension; the
 * `.drawio.svg`/`.drawio.png` exports are NOT here — those are an SVG and a
 * raster image with the model embedded, and the `svg`/`image` viewers already
 * draw them.
 */
const DRAWIO_EXTENSIONS: Record<string, true> = { drawio: true, dio: true };

/**
 * A viewer that draws BYTES rather than a text buffer.
 *
 * The editor keeps no buffer and offers no Save for these: the bytes are
 * fetched (or read from the tab's live handle) and painted, so a write would
 * have nothing to write from. `image` is here because it already worked this
 * way — this is the generalisation, not a second rule.
 */
export const BINARY_VIEWERS: Record<ViewerKind, true | undefined> = {
  image: true,
  video: true,
  audio: true,
  pdf: true,
  docx: true,
  spreadsheet: true,
  code: undefined,
  markdown: undefined,
  html: undefined,
  svg: undefined,
  csv: undefined,
  drawio: undefined,
};

/**
 * A viewer with a source ⇄ rendered toggle, which is the toolbar's eye button.
 *
 * `csv` is here even though it has no separate "source" surface: the grid IS
 * the preview and the raw text is the code surface, which is exactly the pair
 * the toggle switches between. `image` and the document kinds are not — they
 * have no text form to toggle to.
 *
 * This answers "is there a toggle", NOT "which side opens first" — that is
 * `DEFAULT_PREVIEW`, and an HTML page is the case where the two answers differ.
 */
export const RENDERED_VIEWERS: Record<ViewerKind, true | undefined> = {
  markdown: true,
  html: true,
  svg: true,
  csv: true,
  drawio: true,
  code: undefined,
  image: undefined,
  video: undefined,
  audio: undefined,
  pdf: undefined,
  docx: undefined,
  spreadsheet: undefined,
};

/**
 * The side a rendered kind opens on, when the user has not chosen one.
 *
 * A markdown page, a CSV grid, an SVG and a drawio diagram open RENDERED: that
 * is what the user opened them to read. An HTML page opens its SOURCE instead,
 * because editing one is the common case and a page that runs scripts would
 * otherwise start doing so the instant the tab appears.
 *
 * Kept separate from `RENDERED_VIEWERS` because the two questions are different
 * and collapsing them makes the eye button disappear from the one kind whose
 * default is the source.
 */
export const DEFAULT_PREVIEW: Record<ViewerKind, true | undefined> = {
  markdown: true,
  svg: true,
  csv: true,
  drawio: true,
  html: undefined,
  code: undefined,
  image: undefined,
  video: undefined,
  audio: undefined,
  pdf: undefined,
  docx: undefined,
  spreadsheet: undefined,
};

/**
 * Whether a kind opens on its rendered side when the user has not chosen.
 *
 * The single spelling of `DEFAULT_PREVIEW[kind] === true`, because both editors
 * need the answer and "the table's entry is undefined" is not a fact a call site
 * should have to re-derive: one of them would eventually write `?? hasPreview`
 * and quietly turn HTML back into a preview-on-open file.
 */
export function opensInPreview(kind: ViewerKind): boolean {
  return DEFAULT_PREVIEW[kind] === true;
}

/**
 * The word a status strip prints for a viewer kind.
 *
 * The phone's footer reads this instead of the language badge, because a byte
 * viewer has no text buffer: a PDF drawn in an iframe reported `TEXT · 1 lines ·
 * 0 chars` — the empty buffer's statistics describing a document that is not
 * text at all. The desktop pane has no such strip, so this label exists for the
 * surface that does.
 */
export const VIEWER_LABELS: Record<ViewerKind, string> = {
  code: 'Text',
  markdown: 'Markdown',
  html: 'HTML',
  svg: 'SVG',
  csv: 'CSV',
  image: 'Image',
  video: 'Video',
  audio: 'Audio',
  pdf: 'PDF',
  docx: 'Document',
  spreadsheet: 'Spreadsheet',
  drawio: 'Diagram',
};

/**
 * The viewer for a path.
 *
 * Order is load-bearing in one place: `svg` is checked before the raster-image
 * table, because an SVG is a picture to the eye while its bytes are editable
 * XML text — and `file-kind` deliberately leaves it on the text path for that
 * reason. The viewer still renders it as a picture; the eye toggle is what
 * gives the source back.
 */
export function viewerKindFor(filePath: string | undefined | null): ViewerKind {
  const ext = getFileExtension(filePath);
  if (!ext) return 'code';
  if (ext === 'svg') return 'svg';
  if (DRAWIO_EXTENSIONS[ext]) return 'drawio';
  if (MARKDOWN_EXTENSIONS[ext]) return 'markdown';
  if (HTML_EXTENSIONS[ext]) return 'html';
  if (getImageMimeType(filePath)) return 'image';
  if (getVideoMimeType(filePath)) return 'video';
  if (getAudioMimeType(filePath)) return 'audio';
  if (ext === 'pdf') return 'pdf';
  if (DOCX_EXTENSIONS[ext]) return 'docx';
  if (SHEET_EXTENSIONS[ext]) return 'spreadsheet';
  if (CSV_EXTENSIONS[ext]) return 'csv';
  return 'code';
}
