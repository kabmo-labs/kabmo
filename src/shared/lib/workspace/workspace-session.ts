/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The per-folder workspace session: a chat-shaped UI scope that is not a chat.
 *
 * The folder header's workspace button opens the folder's panels under an id of
 * its own, so the right-panel view, widths, repo scope, open files and terminal
 * state survive a reload per folder. That id must be recognisable everywhere a
 * real session id is read, or the app treats it as one: the sidebar hydrates a
 * pending row, the last-opened recorder stores a session that never existed,
 * and the chat timeline fetches a transcript for it.
 *
 * One prefix and one predicate keep those readers agreeing.
 */

export const WORKSPACE_SESSION_PREFIX = 'workspace-';

/**
 * The sidebar's button asked for this folder's panels, from either layout.
 * A repeat press must reveal the column without changing the URL.
 */
export const WORKSPACE_PANELS_OPEN_EVENT = 'omp:open-workspace-panels';

/** The synthetic session id a workspace folder's panels persist under. */
export function workspaceSessionId(folderId: string | number): string {
  return `${WORKSPACE_SESSION_PREFIX}${String(folderId)}`;
}

/** True for an id this module minted, never for a real omp/numeric session. */
export function isWorkspaceSessionId(id: unknown): id is string {
  return typeof id === 'string' && id.startsWith(WORKSPACE_SESSION_PREFIX) && id.length > WORKSPACE_SESSION_PREFIX.length;
}

/** The folder id inside a workspace session id, or null for a real session. */
export function workspaceFolderIdFromSessionId(id: unknown): string | null {
  return isWorkspaceSessionId(id) ? id.slice(WORKSPACE_SESSION_PREFIX.length) : null;
}
