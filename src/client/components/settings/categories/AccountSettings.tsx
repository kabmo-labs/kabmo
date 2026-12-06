/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Settings → Accounts. Root manages the roster; a member sees only itself.
 *
 * The list and detail use the shared settings master/detail shell, so a phone
 * gets the same one-band drill every other two-pane category has.
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import { KeyRound, Loader2, Plus, Trash2, UserRound } from 'lucide-preact';
import { SettingsMasterDetail } from '@/client/components/settings/master-detail';
import { useSettingsMasterDetail } from '@/client/hooks/settings/master-detail';
import { useAccounts } from '@/client/hooks/settings/accounts';
import { useAccount, setAccount, setAccountList } from '@/client/hooks/ui/auth';
import { useToasts } from '@/client/hooks/ui/toasts';
import type { AccountListItem } from '@kabmo-labs/kabmo-auth/account';
import {
  AddAccountDialog,
  DeleteAccountDialog,
  ResetPasswordDialog,
} from '@/client/components/settings/categories/account-settings/Dialogs';

const INPUT_CLASS =
  'w-full bg-paper border border-ink/20 rounded-md px-3 py-2 text-xs font-medium text-ink outline-none focus:border-ink/60 transition-colors shadow-2xs disabled:opacity-60';

function RoleBadge({ role }: { role: AccountListItem['role'] }) {
  return (
    <span className="shrink-0 rounded bg-ink/10 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-ink/60">
      {role}
    </span>
  );
}

function AccountNameField({ account, onCommit, disabled }: {
  account: AccountListItem;
  onCommit: (name: string) => void;
  disabled: boolean;
}) {
  const [draft, setDraft] = useState(account.name);
  useEffect(() => setDraft(account.name), [account.name]);
  const commit = () => {
    const next = draft.trim();
    if (!next || next === account.name) {
      setDraft(account.name);
      return;
    }
    onCommit(next);
  };
  return (
    <div className="space-y-2">
      <label htmlFor="account-name-input" className="block text-xs font-semibold text-ink">Display name</label>
      <input
        id="account-name-input"
        className={INPUT_CLASS}
        value={draft}
        disabled={disabled}
        onInput={(event) => setDraft(event.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
          if (event.key === 'Escape') { setDraft(account.name); event.currentTarget.blur(); }
        }}
      />
      <p className="text-[11px] text-ink/50">Shown on the login screen and in the sidebar footer.</p>
    </div>
  );
}

export function AccountSettings() {
  const state = useAccounts();
  const masterDetail = useSettingsMasterDetail();
  const { pushToast } = useToasts();
  const signedIn = useAccount();
  const isRoot = signedIn?.role === 'root';
  const [selectedId, setSelectedId] = useState<string>('');
  const [addOpen, setAddOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<AccountListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AccountListItem | null>(null);

  // The footer's switcher reads the roster the page was served with. Root can
  // add, rename or delete an account here without a reload, so the two must
  // share the list the settings page just read; a member only ever sees itself
  // and must not replace the full roster with that one row.
  useEffect(() => {
    if (isRoot && !state.isLoading) setAccountList(state.accounts);
  }, [isRoot, state.accounts, state.isLoading]);

  useEffect(() => {
    if (selectedId && state.accounts.some((entry) => entry.id === selectedId)) return;
    setSelectedId(state.currentAccountId || state.accounts[0]?.id || '');
  }, [selectedId, state.accounts, state.currentAccountId]);

  const selected = useMemo(
    () => state.accounts.find((entry) => entry.id === selectedId) ?? state.accounts[0] ?? null,
    [selectedId, state.accounts],
  );

  const refreshIdentity = (name: string) => {
    const account = signedIn;
    if (!account || account.id !== selected?.id) return;
    setAccount({ ...account, name }, Math.max(1, state.accounts.length));
  };

  const rename = async (name: string) => {
    if (!selected) return;
    try {
      await state.rename(selected.id, name);
      refreshIdentity(name);
      pushToast('Account name saved', 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : String(error), 'error');
    }
  };

  if (state.isLoading) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-ink/50">
        <Loader2 size={14} className="animate-spin" /> Loading accounts…
      </div>
    );
  }

  if (!state.enabled) {
    return (
      <div className="p-6 md:p-8">
        <div className="max-w-xl rounded-xl border border-ink/15 bg-paper px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Authentication is off</h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ink/60">
            This instance has no login. Accounts can only be used when Kabmo is started with
            <code className="mx-1 rounded bg-ink/5 px-1 py-0.5 font-mono text-[10px]">--ui-password</code>.
          </p>
        </div>
      </div>
    );
  }

  const canManage = isRoot && selected !== null;

  return (
    <div className="w-full h-full flex flex-col overflow-hidden bg-paper text-ink">
      <SettingsMasterDetail
        pane={masterDetail.pane}
        onBack={masterDetail.back}
        listLabel="Accounts"
        detailLabel={selected?.name ?? 'Account'}
        detailDescription={selected ? `${selected.ownedWorkspaces} owned · ${selected.sharedWorkspaces} shared` : undefined}
        list={
          <div className="w-full md:w-64 md:border-r border-ink/10 h-full flex flex-col bg-paper/50 flex-shrink-0">
            <div className="h-10 px-3.5 border-b border-ink/10 flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">{state.accounts.length} account{state.accounts.length === 1 ? '' : 's'}</span>
              {isRoot && (
                <button type="button" onClick={() => setAddOpen(true)} aria-label="Add account" title="Add account" className="p-1 rounded text-ink/60 hover:text-ink hover:bg-ink/5 cursor-pointer">
                  <Plus size={15} />
                </button>
              )}
            </div>
            <div className="flex-1 scrollbar-overlay-container p-1.5 space-y-0.5">
              {state.loadError && <p className="px-2 py-2 text-[11px] text-error-text">{state.loadError}</p>}
              {state.accounts.map((account) => (
                <button
                  key={account.id}
                  type="button"
                  onClick={() => { setSelectedId(account.id); masterDetail.openDetail(); }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${account.id === selected?.id ? 'bg-ink/10' : 'hover:bg-ink/5'}`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <UserRound size={14} className="shrink-0 text-ink/50" />
                      <span className="truncate text-[11.5px] font-medium text-ink">{account.name}</span>
                    </span>
                    <RoleBadge role={account.role} />
                  </span>
                  <span className="mt-0.5 block pl-5 text-[10.5px] text-ink/45">
                    {account.ownedWorkspaces} owned · {account.sharedWorkspaces} shared
                  </span>
                </button>
              ))}
            </div>
          </div>
        }
        detail={
          selected ? (
            <div className="flex-1 min-h-0 scrollbar-overlay-container p-6 md:p-8 space-y-7">
              <div className="flex items-start justify-between gap-4 border-b border-ink/10 pb-4">
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-bold tracking-tight text-ink">{selected.name}</h2>
                  <p className="mt-0.5 text-[11px] text-ink/50">{selected.role === 'root' ? 'Primary account' : 'Member account'}</p>
                </div>
                <RoleBadge role={selected.role} />
              </div>

              <AccountNameField account={selected} disabled={!canManage && selected.id !== signedIn?.id} onCommit={(name) => void rename(name)} />

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-ink">Password</h3>
                {selected.role === 'root' ? (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setResetTarget(selected)}
                      disabled={selected.id !== signedIn?.id}
                      className="inline-flex items-center gap-1.5 rounded-md border border-ink/20 px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-ink/40 disabled:opacity-40"
                    >
                      <KeyRound size={12} /> Change password for this run
                    </button>
                    <p className="text-[11px] leading-relaxed text-ink/55">
                      Root's next start takes <code className="font-mono">--ui-password</code> again.
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setResetTarget(selected)}
                    disabled={!canManage && selected.id !== signedIn?.id}
                    className="inline-flex items-center gap-1.5 rounded-md border border-ink/20 px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-ink/40 disabled:opacity-40"
                  >
                    <KeyRound size={12} /> Reset password
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-ink">Workspaces</h3>
                <p className="text-[11.5px] text-ink/60">{selected.ownedWorkspaces} owned · {selected.sharedWorkspaces} shared with this account</p>
              </div>

              {canManage && selected.role !== 'root' && (
                <div className="space-y-2 border-t border-ink/10 pt-5">
                  <h3 className="text-xs font-semibold text-ink">Danger zone</h3>
                  <button type="button" onClick={() => setDeleteTarget(selected)} className="inline-flex items-center gap-1.5 rounded-md border border-error/30 px-2.5 py-1.5 text-[11px] font-medium text-error-text hover:bg-error/5">
                    <Trash2 size={12} /> Delete account
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center text-xs text-ink/50">No account selected.</div>
          )
        }
      />

      <AddAccountDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={async (name, password) => {
          await state.create(name, password);
          setAccount(signedIn, Math.max(1, state.accounts.length + 1));
        }}
      />
      <ResetPasswordDialog
        account={resetTarget}
        requiresCurrent={resetTarget?.id === signedIn?.id}
        onClose={() => setResetTarget(null)}
        onSubmit={(newPassword, currentPassword) => (
          resetTarget?.id === signedIn?.id
            ? state.changeOwnPassword(currentPassword ?? '', newPassword)
            : state.resetPassword(resetTarget!.id, newPassword, currentPassword)
        )}
      />
      <DeleteAccountDialog
        account={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onSubmit={async () => {
          await state.remove(deleteTarget!.id, 'root');
          setAccount(signedIn, Math.max(1, state.accounts.length - 1));
        }}
      />
    </div>
  );
}
