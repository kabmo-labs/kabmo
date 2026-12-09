/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The outline, as a collapsible section at the BOTTOM of the Files panel.
 *
 * The shape is the Source Control panel's stash section, deliberately: the same
 * full-width `<button aria-expanded aria-controls>` toggle, the same `▸`/`▾`
 * glyph in a `w-3 font-mono` track, and the same `.section-reveal` body that
 * stays MOUNTED and `inert` while collapsed. Three sections in the git panel
 * already taught the reader that mark, and a fourth control drawn another way
 * reads as a different kind of thing.
 *
 * It is pinned below the tree rather than placed inside its scroller: the tree
 * is the `flex-1` member, so opening the outline SHRINKS the tree instead of
 * pushing the section off the bottom of a list the reader would have to chase.
 *
 * **The rows describe the file the EDITOR has open, not a row the tree
 * selected.** A click in the tree opens a tab; the editor is what holds the
 * buffer, and the outline is read from that buffer (`editor-document.ts`) so its
 * line numbers match what is on screen — including edits still waiting on the
 * debounced autosave. A diff tab, a binary viewer and a file a plugin draws all
 * publish a state with a reason, and the section prints the reason instead of an
 * empty list that would read as "this file has nothing in it".
 */

import { useId, useRef } from 'preact/hooks';
import { useSyncExternalStore } from 'preact/compat';
import { ListTree } from 'lucide-preact';
import { OutlineKindIcon, outlineKindLabel } from '@/client/components/common/outline-kind-icon';
import { getEditorDocument, subscribeEditorDocument } from '@/client/lib/editor-document';
import { setLineReveal } from '@/client/lib/line-reveal';
import { setHeadingReveal } from '@/client/lib/heading-reveal';
import { useSessionState } from '@/client/hooks/workspace/session-state';
import { useOutlineView } from '@/client/hooks/editor/use-outline-view';
import { useOutlineResize } from '@/client/hooks/editor/use-outline-resize';
import type { OutlineSymbol } from '@/shared/lib/code/outline/types';
import { outlineTruncatedNotice } from '@/shared/lib/code/outline/rows';
import { OUTLINE_MIN_HEIGHT } from '@/shared/lib/code/outline/resize';
import { headingPreviewTarget } from '@/shared/lib/markdown/headings';

export function OutlineSection() {
  const [expanded, setExpanded] = useSessionState<boolean>('files.outlineExpanded', false);
  const bodyId = useId();
  const sectionRef = useRef<HTMLDivElement | null>(null);
  const resize = useOutlineResize(sectionRef);
  const current = useSyncExternalStore(subscribeEditorDocument, getEditorDocument);

  // Recomputed from the LIVE buffer, so an edit moves the rows with it. The
  // scan is a depth-aware line walk (see `outline/extract.ts`): measured at
  // 0.1–2.2 ms on this repository's largest sources.
  const { symbols, total, truncated, notice } = useOutlineView({
    content: current.content,
    language: current.language,
    state: current.state,
    note: current.note,
    path: current.path,
  });

  // A diff tab HIDES the section rather than explaining that it has none. The
  // reader is comparing two versions of a file, where there is no source
  // document to outline, and a section that only ever said so occupied the
  // panel's floor for a question nobody asked. Every other state still renders,
  // because each of those is about a file that IS open.
  if (current.state === 'diff') return null;

  /**
   * What a row DOES depends on which of the two views is on screen, and that is
   * the whole point of the preview flag: a preview has no lines and no code
   * surface, so a row there is a TABLE OF CONTENTS entry — it scrolls the
   * rendered document to its heading and the reader stays in the document. The
   * line request would either do nothing (no surface) or throw them out of the
   * page they are reading.
   */
  const preview = current.preview;

  const jump = (symbol: OutlineSymbol, index: number) => {
    if (!current.path) return;
    if (preview) {
      // Markdown's outline is headings and nothing else (`markdownOutline`), so
      // this always resolves; the guard is the invariant, not a branch a reader
      // can reach.
      const heading = headingPreviewTarget(symbols, index);
      if (heading) setHeadingReveal({ path: current.path, ...heading });
      return;
    }
    // The row publishes the request; the editor that holds this file serves it
    // — selecting the NAME and scrolling the line into view — and clears the
    // store. The file is already the editor's active tab: the outline is its
    // own description. The column/length come from the extractor's own match
    // indices, so the selection covers the identifier rather than the line's
    // first word.
    setLineReveal({ path: current.path, line: symbol.line, column: symbol.column, length: symbol.name.length });
  };

  return (
    <div ref={sectionRef} className="relative border-t border-ink/10 bg-canvas/30 flex-shrink-0">
      {/* The divider is the grip, and it is present in BOTH states: the
          pointer must find `row-resize` before the section is opened, or the
          control that gives the reader a taller outline is invisible until
          they already found it. A press while collapsed opens the section —
          dragging a body that is clipped to 0fr would move nothing on screen —
          and then the normal drag takes over.

          While collapsed it is an OVERLAY on the section's top edge instead of
          a row above the header: a 12px strip in the flow made the collapsed
          section 41px tall and pushed the "Outline" label 6.5px below its
          middle (measured in Chromium), which read as a misaligned footer. The
          strip still covers the same 12px, so the gesture is unchanged; the
          label is now the section's only in-flow row and sits centered. */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize outline"
        aria-valuemin={OUTLINE_MIN_HEIGHT}
        aria-valuemax={resize.max}
        aria-valuenow={resize.height}
        title="Drag to resize the outline"
        tabIndex={0}
        onPointerDown={(event) => {
          if (!expanded) setExpanded(true);
          resize.onPointerDown(event);
        }}
        onKeyDown={(event) => {
          if (!expanded) setExpanded(true);
          resize.onKeyDown(event);
        }}
        className={`group flex h-3 w-full cursor-row-resize touch-none justify-center outline-none focus-visible:bg-ink/5 ${
          expanded
            ? 'items-center'
            : 'absolute inset-x-0 top-0 z-10 items-start'
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-0.5 w-6 rounded-full transition-colors ${
            resize.resizing ? 'bg-ink/50' : 'bg-ink/20 group-hover:bg-ink/40'
          }`}
        />
      </div>

      <div className="flex items-center hover:bg-ink/5 transition-colors">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-controls={bodyId}
          // The visible label is the word plus a count badge, so the accessible
          // name would change with the symbol count ("Outline 8"). A stable name
          // is what makes the control addressable by role — and what a screen
          // reader announces without the badge read as part of the label.
          aria-label="Outline"
          title={expanded ? 'Hide outline' : 'Show outline'}
          className="flex flex-1 min-w-0 items-center space-x-1 py-1.5 pl-3 pr-2 text-left font-semibold text-xs text-ink transition-colors cursor-pointer"
        >
          {/* `font-mono` is what makes this the SAME mark as the git panel's
              sections: the same codepoint in the sans stack comes out a quarter
              smaller (measured there as 4.65px of ink against 3.49px). */}
          <span className="w-3 text-center font-mono" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
          <ListTree size={12} />
          <span>Outline</span>
          {total > 0 && (
            <span className="font-normal ml-1 border border-ink/20 rounded-full px-1.5 text-[10px] text-ink/50">
              {truncated ? `${symbols.length}/${total.toLocaleString()}` : total}
            </span>
          )}
        </button>
      </div>

      {/* Mounted in both states so the reveal animates, and `inert` while
          collapsed so a hidden row is not tabbable. The clamp child carries no
          padding: `overflow: hidden` clips the content box, never the padding
          box, which left a sliver of body under a collapsed section. */}
      <div className="section-reveal" data-expanded={expanded} id={bodyId} inert={!expanded}>
        <div>
          <div className="px-2 pb-2">
            {symbols.length === 0 ? (
              <div className="px-1 text-[10px] text-ink/40 italic py-1">{notice}</div>
            ) : (
              <div
                className="overflow-y-auto scrollbar-overlay-container flex flex-col"
                style={{ height: `${resize.height}px` }}
              >
                {symbols.map((symbol, index) => (
                  <button
                    key={`${symbol.line}:${symbol.kind}:${symbol.name}`}
                    type="button"
                    onClick={() => jump(symbol, index)}
                    // A preview has no line numbers to name, and a TOC entry
                    // that read "line 9" would describe a document the reader
                    // cannot see. The label says what the click does instead.
                    aria-label={
                      preview
                        ? `${outlineKindLabel(symbol.kind)} ${symbol.name}`
                        : `${outlineKindLabel(symbol.kind)} ${symbol.name}, line ${symbol.line}`
                    }
                    title={
                      preview
                        ? `Jump to ${outlineKindLabel(symbol.kind).toLowerCase()}`
                        : `${outlineKindLabel(symbol.kind)} · line ${symbol.line}`
                    }
                    className="flex w-full min-w-0 items-center gap-1.5 rounded px-1 py-0.5 text-left transition-colors hover:bg-ink/5 active:bg-ink/10"
                    style={{ paddingLeft: `${4 + symbol.depth * 12}px` }}
                  >
                    <OutlineKindIcon kind={symbol.kind} />
                    <span className="min-w-0 flex-1 truncate text-[11px] font-mono text-ink/80">{symbol.name}</span>
                    {!preview && (
                      <span className="flex-shrink-0 font-mono text-[10px] text-ink/35">{symbol.line}</span>
                    )}
                  </button>
                ))}
                {truncated && (
                  <div className="px-1 py-1 text-[10px] italic text-ink/40">
                    {outlineTruncatedNotice(total)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
