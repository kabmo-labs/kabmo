/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** Settings → Accounts data and writes. Every refusal keeps the server's text. */

import { useCallback, useEffect, useState } from 'preact/hooks';
import type { AccountListItem } from '@kabmo-labs/kabmo-auth/account';
import { isRecord } from '@kabmo-labs/kabmo-guards';

interface AccountsPayload {
  enabled: boolean;
  currentAccountId: string;
  accounts: AccountListItem[];
}

function readPayload(value: unknown): AccountsPayload | null {
  if (!isRecord(value) || !Array.isArray(value.accounts)) return null;
  const accounts: AccountListItem[] = [];
  for (const row of value.accounts) {
    if (!isRecord(row)) continue;
    if (typeof row.id !== 'string' || typeof row.name !== 'string') continue;
    if (row.role !== 'root' && row.role !== 'member') continue;
    accounts.push({
      id: row.id,
      name: row.name,
      role: row.role,
      createdAt: typeof row.createdAt === 'string' ? row.createdAt : null,
      ownedWorkspaces: typeof row.ownedWorkspaces === 'number' ? row.ownedWorkspaces : 0,
      sharedWorkspaces: typeof row.sharedWorkspaces === 'number' ? row.sharedWorkspaces : 0,
    });
  }
  return {
    enabled: value.enabled === true,
    currentAccountId: typeof value.currentAccountId === 'string' ? value.currentAccountId : '',
    accounts,
  };
}

async function payloadOf(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

function refusal(response: Response, data: unknown): never {
  const message = isRecord(data) && typeof data.error === 'string' ? data.error : `HTTP ${response.status}`;
  throw new Error(message);
}

export interface AccountsState {
  enabled: boolean;
  currentAccountId: string;
  accounts: AccountListItem[];
  isLoading: boolean;
  loadError: string | null;
  refresh: () => Promise<void>;
  create: (name: string, password: string) => Promise<void>;
  rename: (id: string, name: string) => Promise<void>;
  resetPassword: (id: string, newPassword: string, currentPassword?: string) => Promise<void>;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  remove: (id: string, transferTo: string) => Promise<void>;
}

export function useAccounts(): AccountsState {
  const [enabled, setEnabled] = useState(false);
  const [currentAccountId, setCurrentAccountId] = useState('');
  const [accounts, setAccounts] = useState<AccountListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const apply = useCallback((data: unknown) => {
    const payload = readPayload(data);
    if (!payload) return false;
    setEnabled(payload.enabled);
    setCurrentAccountId(payload.currentAccountId);
    setAccounts(payload.accounts);
    return true;
  }, []);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/accounts');
      const data = await payloadOf(response);
      if (!response.ok) refusal(response, data);
      if (!apply(data)) throw new Error('The account list was not understood');
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
    }
  }, [apply]);

  useEffect(() => {
    void refresh().finally(() => setIsLoading(false));
  }, [refresh]);

  const create = useCallback(async (name: string, password: string) => {
    const response = await fetch('/api/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, password }),
    });
    const data = await payloadOf(response);
    if (!response.ok) refusal(response, data);
    await refresh();
  }, [refresh]);

  const rename = useCallback(async (id: string, name: string) => {
    const response = await fetch(`/api/accounts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const data = await payloadOf(response);
    if (!response.ok) refusal(response, data);
    await refresh();
  }, [refresh]);

  const resetPassword = useCallback(async (id: string, newPassword: string, currentPassword?: string) => {
    const response = await fetch(`/api/accounts/${encodeURIComponent(id)}/password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword, ...(currentPassword ? { currentPassword } : {}) }),
    });
    const data = await payloadOf(response);
    if (!response.ok) refusal(response, data);
  }, []);

  const changeOwnPassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const response = await fetch('/api/auth/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await payloadOf(response);
    if (!response.ok) refusal(response, data);
  }, []);

  const remove = useCallback(async (id: string, transferTo: string) => {
    const response = await fetch(`/api/accounts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transferTo }),
    });
    const data = await payloadOf(response);
    if (!response.ok) refusal(response, data);
    await refresh();
  }, [refresh]);

  return {
    enabled,
    currentAccountId,
    accounts,
    isLoading,
    loadError,
    refresh,
    create,
    rename,
    resetPassword,
    changeOwnPassword,
    remove,
  };
}
