/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The editor's Replace all gate.
 *
 * The write is one keystroke away from the find field, so the request only
 * records that confirmation is pending; the buffer changes when the dialog
 * confirms. The bar is opened by the request because the chord reaches this
 * hook with the bar closed, and a dialog that is not mounted cannot ask.
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { replaceAllMatches } from '@/shared/lib/code/editor/find-replace';
import type { FindOptions } from '@/shared/lib/code/editor/find-scan';

export interface UseReplaceAllOptions {
  text: string;
  query: string;
  replacement: string;
  options: FindOptions;
  /** Matches in the widget's list; 0 disables the request. */
  matchCount: number;
  /** The caret anchor the replacement re-aims from. */
  anchorRef: RefObject<number | null>;
  applyDocument: (value: string, caretStart: number, caretEnd: number) => void;
  reseed: (anchor: number) => void;
  /** Whether the bar is on screen; closing it drops a pending request. */
  open: boolean;
  /** Switching documents drops it too: the match may belong to the old buffer. */
  documentKey: string;
  /** The request mounts the bar and its replace row, where the dialog lives. */
  setBarOpen: (open: boolean) => void;
  setReplaceRowOpen: (open: boolean) => void;
}

export interface ReplaceAllControl {
  pending: boolean;
  request: () => void;
  confirm: () => void;
  cancel: () => void;
}

export function useReplaceAll({
  text,
  query,
  replacement,
  options,
  matchCount,
  anchorRef,
  applyDocument,
  reseed,
  open,
  documentKey,
  setBarOpen,
  setReplaceRowOpen,
}: UseReplaceAllOptions): ReplaceAllControl {
  const [pending, setPending] = useState(false);

  const write = useCallback(() => {
    const next = replaceAllMatches(text, query, replacement, options);
    if (next === null || next === text) return;
    const caret = Math.min(anchorRef.current ?? 0, next.length);
    applyDocument(next, caret, caret);
    reseed(caret);
  }, [text, query, replacement, options, anchorRef, applyDocument, reseed]);

  const request = useCallback(() => {
    if (matchCount === 0) return;
    setBarOpen(true);
    setReplaceRowOpen(true);
    setPending(true);
  }, [matchCount, setBarOpen, setReplaceRowOpen]);

  const confirm = useCallback(() => {
    setPending(false);
    write();
  }, [write]);

  const cancel = useCallback(() => setPending(false), []);

  // A close or a document switch invalidates the request: the bar is gone, or
  // the offsets it described belong to a buffer that is no longer on screen.
  useEffect(() => {
    if (!open) setPending(false);
  }, [open, documentKey]);

  return { pending, request, confirm, cancel };
}
