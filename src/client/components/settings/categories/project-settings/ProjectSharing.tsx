/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The project detail's sharing section.
 *
 * A collaborator reads the same directory and chats as the owner; there is no
 * copy. Owner-only, because sharing is a permission change rather than a
 * workspace preference.
 */

import { useEffect, useState } from 'preact/hooks';
import { Loader2, Users, X } from 'lucide-preact';
import type { AccountListItem, ProjectConfigItem } from '@/shared/types';
import { SearchSelect } from '@/client/components/common/search-select';

interface ProjectSharingProps {
  project: ProjectConfigItem;
  onChanged: () => Promise<void> | void;
  onError: (message: string) => void;
}

export function ProjectSharing({ project, onChanged, onError }: ProjectSharingProps) {
  const [accounts, setAccounts] = useState<AccountListItem[]>([]);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/accounts')
      .then((response) => response.json())
      .then((data: { accounts?: AccountListItem[] }) => {
        if (active) setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  if (project.canManage !== true) {
    return (
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-ink">Sharing</h3>
        <p className="text-[11.5px] text-ink/55">
          Shared by {project.ownerName ?? 'another account'}. Only the owner can change access.
        </p>
      </div>
    );
  }

  const shares = project.shares ?? [];
  const candidates = accounts.filter((account) => (
    account.id !== project.ownerAccountId && !shares.some((share) => share.accountId === account.id)
  ));

  const request = async (url: string, init: RequestInit) => {
    setBusy(true);
    try {
      const response = await fetch(url, init);
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(data?.error ?? `HTTP ${response.status}`);
      await onChanged();
    } catch (error) {
      onError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const share = () => {
    if (!selected || project.folderId === undefined) return;
    void request(`/api/folders/${project.folderId}/shares`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: selected }),
    }).then(() => setSelected(''));
  };

  const remove = (accountId: string) => {
    if (project.folderId === undefined) return;
    void request(`/api/folders/${project.folderId}/shares/${encodeURIComponent(accountId)}`, { method: 'DELETE' });
  };

  return (
    <div className="space-y-3 border-t border-ink/10 pt-5">
      <div className="flex items-center gap-2">
        <Users size={14} className="text-ink/50" />
        <h3 className="text-xs font-semibold text-ink">Sharing</h3>
      </div>
      <p className="text-[11px] text-ink/50">
        Shared accounts can open chats, edit files and run agents here. Only the owner can rename, rebind, share or delete this workspace.
      </p>
      <div className="space-y-1.5">
        {shares.length === 0 ? (
          <p className="text-[11.5px] text-ink/45">Not shared with anyone.</p>
        ) : shares.map((share) => (
          <div key={share.accountId} className="flex items-center justify-between rounded-md border border-ink/10 px-2.5 py-1.5">
            <span className="text-[11.5px] text-ink/75">{share.name}</span>
            <button type="button" onClick={() => remove(share.accountId)} disabled={busy} className="p-0.5 rounded text-ink/40 hover:text-error-text hover:bg-error/10 disabled:opacity-40" aria-label={`Stop sharing with ${share.name}`}>
              <X size={12} />
            </button>
          </div>
        ))}
      </div>
      {candidates.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchSelect
              value={selected}
              options={candidates.map((account) => ({ value: account.id, label: account.name }))}
              triggerLabel={candidates.find((account) => account.id === selected)?.name ?? 'Choose an account'}
              placeholder="Choose an account"
              ariaLabel="Share with account"
              onChange={setSelected}
              allowEmpty
              searchable={candidates.length > 10}
              heading="Share with"
              icon={() => <Users size={13} className="text-ink/50" />}
            />
          </div>
          <button type="button" onClick={share} disabled={!selected || busy} className="shrink-0 rounded-md border border-ink/20 px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-ink/40 disabled:opacity-40 inline-flex items-center gap-1.5">
            {busy && <Loader2 size={11} className="animate-spin" />}
            Share
          </button>
        </div>
      )}
    </div>
  );
}
