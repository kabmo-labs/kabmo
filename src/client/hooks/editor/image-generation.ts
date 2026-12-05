/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The cache-bust generation an image's raw URL carries beside the revision.
 *
 * A browser keys a decoded `<img>` on its URL and reuses that frame for an
 * identical URL even when the response is `no-store` — measured in Chromium:
 * unmounting and re-mounting the same `<img src>` after the bytes changed issued
 * no request at all, while WebKit re-fetched. So `revision` alone is not enough:
 * it resets to 0 on a fresh mount, and the same URL then comes back. This
 * counter advances every time a file becomes the ACTIVE tab (a mount, a tab
 * switch, a re-open), so the URL can never name a frame the browser decoded from
 * older bytes.
 */
let sequence = 0;

/** A value no earlier image URL has carried. */
export function nextImageGeneration(): number {
  sequence += 1;
  return sequence;
}
