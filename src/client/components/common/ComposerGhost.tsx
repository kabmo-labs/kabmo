/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The inline ghost suffix under a textarea's caret.
 *
 * A `<textarea>` cannot style a range of text, so the suffix is painted by a
 * mirror element over the real control: the prefix (transparent) puts the
 * span at the caret, and the ghost span is the only visible text. Font,
 * padding, border, wrapping and scroll are copied from the textarea on every
 * render, which is what keeps the ghost on the same line as the caret across
 * the five composer styles and the `console` monospace override.
 *
 * The span is a pointer affordance as well: phones have no Tab key, so tapping
 * the suffix accepts it. The textarea keeps its own text and caret throughout;
 * accepting is the composer's job, and no text is ever typed into the mirror.
 */

import { useCallback, useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import type { RefObject } from 'preact/compat';

export interface ComposerGhostProps {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  cursor: number;
  suffix: string;
  onAccept: () => void;
}

/** Typography and box metrics that decide where a character lands. */
const COPIED_STYLES = [
  'fontFamily',
  'fontSize',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'textAlign',
  'textIndent',
  'textTransform',
  'tabSize',
  'direction',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
] as const;

export function ComposerGhost({ textareaRef, value, cursor, suffix, onAccept }: ComposerGhostProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const sync = useCallback(() => {
    const textarea = textareaRef.current;
    const frame = frameRef.current;
    const content = contentRef.current;
    if (!textarea || !frame || !content) return;
    const host = frame.parentElement;
    if (!host) return;

    const style = textarea.ownerDocument.defaultView?.getComputedStyle(textarea) ?? getComputedStyle(textarea);
    for (const property of COPIED_STYLES) {
      const name = property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      content.style.setProperty(name, style.getPropertyValue(name));
    }
    content.style.boxSizing = 'border-box';
    content.style.whiteSpace = style.whiteSpace;
    content.style.overflowWrap = style.overflowWrap;
    content.style.wordBreak = style.wordBreak;
    content.style.color = 'transparent';
    content.style.transform = `translate(${-textarea.scrollLeft}px, ${-textarea.scrollTop}px)`;

    const box = textarea.getBoundingClientRect();
    const parent = host.getBoundingClientRect();
    frame.style.left = `${box.left - parent.left}px`;
    frame.style.top = `${box.top - parent.top}px`;
    frame.style.width = `${box.width}px`;
    frame.style.height = `${box.height}px`;
  }, [textareaRef]);

  useLayoutEffect(sync, [sync, value, cursor, suffix]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const onScroll = () => sync();
    textarea.addEventListener('scroll', onScroll, { passive: true });
    return () => textarea.removeEventListener('scroll', onScroll);
  }, [sync, textareaRef]);

  const at = Math.max(0, Math.min(cursor, value.length));
  return (
    <div ref={frameRef} className="pointer-events-none absolute overflow-hidden">
      <div ref={contentRef}>
        <span aria-hidden="true">{value.slice(0, at)}</span>
        <span
          data-testid="composer-ghost"
          role="button"
          tabIndex={-1}
          aria-label={`Accept suggestion: ${suffix}`}
          className="pointer-events-auto cursor-pointer text-ink/35"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onAccept();
          }}
        >
          {suffix}
        </span>
      </div>
    </div>
  );
}
