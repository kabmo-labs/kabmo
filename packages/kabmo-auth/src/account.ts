/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** A person who can sign in to this Kabmo instance. */
export type AccountRole = 'root' | 'member';

/** The identity facts shared by the login picker, the navbar and settings. */
export interface AccountSummary {
  id: string;
  name: string;
  role: AccountRole;
}

/** One row in Settings → Accounts. */
export interface AccountListItem extends AccountSummary {
  createdAt: string | null;
  /** Workspaces this account owns. */
  ownedWorkspaces: number;
  /** Workspaces owned by someone else and shared with this account. */
  sharedWorkspaces: number;
}

/** An account a workspace is shared with. */
export interface AccountShare {
  accountId: string;
  name: string;
  role: AccountRole;
}

/** What `GET /api/accounts` answers. */
export interface AccountsPayload {
  enabled: boolean;
  currentAccountId: string;
  accounts: AccountListItem[];
}
