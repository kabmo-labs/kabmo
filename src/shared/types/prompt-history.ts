/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One recorded prompt, as the history surfaces (Settings and the palette) read
 * it. `prompts` strings stay the composer's compact recall contract; records
 * carry the identity and timestamp needed for search, deletion and display.
 */
export interface PromptHistoryRecord {
  id: number;
  sessionId: string;
  text: string;
  createdAt: number;
  sessionTitle: string | null;
  /** The workspace folder name the session's cwd resolves to, when known. */
  workspaceName: string | null;
}
