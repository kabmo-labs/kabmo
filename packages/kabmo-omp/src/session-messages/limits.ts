/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Size limits shared by the session readers: the transcript reader, the state
 * tail reader and the title/header reader all bound their work by the same
 * ceiling, so a pathological file is refused consistently instead of by one
 * reader and parsed by the next.
 */

/** Transcripts larger than this are refused rather than read behind a request. */
export const MAX_SESSION_LOAD_BYTES = 512 * 1024 * 1024;

/**
 * How much of a session's END the state readers look at.
 *
 * `model_change` and `thinking_level_change` are a handful of short records
 * appended as the user changes them, so the newest one sits within a few
 * kilobytes of the end. 256 KiB is two orders of magnitude of headroom, and it
 * bounds the read even when a session carries a megabyte of tool output after
 * the last change.
 */
export const STATE_TAIL_BYTES = 256 * 1024;
