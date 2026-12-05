/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The three destructive/identity dialogs Settings → Accounts needs. */

import { useEffect, useState } from 'preact/hooks';
import { Loader2, Lock, Trash2, UserPlus } from 'lucide-preact';
import { Modal } from '@/client/components/common/Modal';
import type { AccountListItem } from '@kabmo-labs/kabmo-auth/account';

const INPUT_CLASS =
  'w-full bg-paper border border-ink/20 rounded-md px-3 py-2 text-xs text-ink outline-none focus:border-ink/60 transition-colors';

function footer(cancel: () => void, submit: () => void, busy: boolean, label: string) {
  return (
    <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-ink/10">
      <button
        type="button"
        onClick={cancel}
        disabled={busy}
        className="px-3.5 py-1.5 rounded-md border border-ink/20 text-xs font-medium text-ink hover:bg-ink/5 transition-colors cursor-pointer disabled:opacity-50"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={submit}
        disabled={busy}
        className="px-3.5 py-1.5 rounded-md bg-ink text-canvas text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
      >
        {busy && <Loader2 size={13} className="animate-spin" />}
        <span>{busy ? 'Saving…' : label}</span>
      </button>
    </div>
  );
}

export function AddAccountDialog({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (name: string, password: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setName('');
    setPassword('');
    setError(null);
  }, [open]);
  if (!open) return null;

  const submit = async () => {
    if (!name.trim()) return setError('Enter a name.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    setBusy(true);
    setError(null);
    try {
      await onSubmit(name.trim(), password);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      onClose={busy ? () => {} : onClose}
      ariaLabel="Add account"
      maxWidthClass="max-w-[480px]"
      header={<div><h2 className="text-sm font-semibold text-ink">Add account</h2><p className="text-[11px] text-ink/50">A separate sign-in with its own workspace list.</p></div>}
      footer={footer(onClose, () => void submit(), busy, 'Add account')}
    >
      <div className="px-5 py-4 space-y-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-ink">Name</span>
          <input className={INPUT_CLASS} value={name} onInput={(event) => setName(event.currentTarget.value)} placeholder="e.g. Alice" autoFocus />
          <span className="block text-[11px] text-ink/50">Shown on the login screen and in the footer.</span>
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-ink">Password</span>
          <input className={INPUT_CLASS} type="password" value={password} onInput={(event) => setPassword(event.currentTarget.value)} placeholder="At least 8 characters" />
        </label>
        <p className="flex items-start gap-2 rounded-md border border-ink/10 bg-ink/[0.03] px-3 py-2 text-[11px] text-ink/60">
          <UserPlus size={13} className="mt-0.5 shrink-0" />
          The account starts with an empty workspace list. Share one from Settings → Projects.
        </p>
        {error && <p className="text-[11px] text-error-text">{error}</p>}
      </div>
    </Modal>
  );
}

export function ResetPasswordDialog({
  account,
  onClose,
  onSubmit,
  requiresCurrent,
}: {
  account: AccountListItem | null;
  onClose: () => void;
  onSubmit: (newPassword: string, currentPassword?: string) => Promise<void>;
  requiresCurrent: boolean;
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setCurrent('');
    setNext('');
    setConfirm('');
    setError(null);
  }, [account?.id]);
  if (!account) return null;

  const submit = async () => {
    if (next.length < 8) return setError('Password must be at least 8 characters.');
    if (next !== confirm) return setError('Passwords do not match.');
    setBusy(true);
    setError(null);
    try {
      await onSubmit(next, requiresCurrent ? current : undefined);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      onClose={busy ? () => {} : onClose}
      ariaLabel={`Reset password for ${account.name}`}
      header={<div><h2 className="text-sm font-semibold text-ink">Reset password</h2><p className="text-[11px] text-ink/50">{account.name}</p></div>}
      footer={footer(onClose, () => void submit(), busy, 'Reset password')}
    >
      <div className="px-5 py-4 space-y-3.5">
        {requiresCurrent && (
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink">Current password</span>
            <input className={INPUT_CLASS} type="password" value={current} onInput={(e) => setCurrent(e.currentTarget.value)} autoFocus />
          </label>
        )}
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-ink">New password</span>
          <input className={INPUT_CLASS} type="password" value={next} onInput={(e) => setNext(e.currentTarget.value)} autoFocus={!requiresCurrent} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-ink">Confirm new password</span>
          <input className={INPUT_CLASS} type="password" value={confirm} onInput={(e) => setConfirm(e.currentTarget.value)} />
        </label>
        <p className="flex items-start gap-2 text-[11px] text-ink/55"><Lock size={12} className="mt-0.5 shrink-0" />Resetting signs out this account's other sessions.</p>
        {error && <p className="text-[11px] text-error-text">{error}</p>}
      </div>
    </Modal>
  );
}

export function DeleteAccountDialog({
  account,
  onClose,
  onSubmit,
}: {
  account: AccountListItem | null;
  onClose: () => void;
  onSubmit: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [account?.id]);
  if (!account) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      onClose={busy ? () => {} : onClose}
      zClass="z-[70]"
      ariaLabel="Delete account"
      maxWidthClass="max-w-[440px]"
      header={<div className="flex items-center gap-3"><Trash2 size={16} className="text-error-text" /><div><h2 className="text-sm font-semibold text-ink">Delete account?</h2><p className="text-[11px] text-ink/50">{account.name}</p></div></div>}
      footer={
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-ink/10">
          <button type="button" onClick={onClose} disabled={busy} className="px-3.5 py-1.5 rounded-md border border-ink/20 text-xs font-medium text-ink hover:bg-ink/5">Cancel</button>
          <button type="button" onClick={() => void submit()} disabled={busy} className="px-3.5 py-1.5 rounded-md bg-error text-error-on text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50">
            {busy && <Loader2 size={13} className="animate-spin" />}
            {busy ? 'Deleting…' : 'Delete account'}
          </button>
        </div>
      }
    >
      <div className="px-5 py-4 space-y-3 text-[11.5px] leading-relaxed text-ink/70">
        <p>This account is signed out everywhere and removed from every shared workspace.</p>
        <p>Owned workspaces ({account.ownedWorkspaces}) transfer to the root account. The directories and chat transcripts stay on disk.</p>
        {error && <p className="text-error-text">{error}</p>}
      </div>
    </Modal>
  );
}
