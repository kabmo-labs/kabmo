/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The account roster, and the password step that completes a switch.
 *
 * Choosing another account cannot swap the cookie on its own: a session token
 * is bound to one account's credential, so the server must see that account's
 * password. The roster therefore yields to a password step, focused the moment
 * it appears, and hands off to the same `/api/auth/login` the login screen uses.
 *
 * It is shared by the desktop dropdown and the phone's modal so the two
 * surfaces cannot disagree about which account is current, what a refusal
 * says, or that the current row is the one marked `Signed in`.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import type { AccountSummary } from '@kabmo-labs/kabmo-auth/account';
import { Check, UserRound } from 'lucide-preact';
import { login, useAccount, useAccountList } from '@/client/hooks/ui/auth';

const ROW_CLASS =
  'flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';

export interface AccountSwitchPanelProps {
  onClose: () => void;
  /** The desktop menu has no shell header, so it names itself. */
  showHeading?: boolean;
}

export function AccountSwitchPanel({ onClose, showHeading = false }: AccountSwitchPanelProps) {
  const account = useAccount();
  const accounts = useAccountList();
  const [pending, setPending] = useState<AccountSummary | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const passwordRef = useRef<HTMLInputElement>(null);

  // The password step is a new screen in the same panel; focus it and let the
  // browser scroll it into view, or a menu near the window's bottom edge opens
  // with the field it is asking for below the visible area.
  useEffect(() => {
    if (pending) passwordRef.current?.focus();
  }, [pending]);

  if (!account) return null;

  const choose = (target: AccountSummary) => {
    if (target.id === account.id) {
      onClose();
      return;
    }
    setPending(target);
    setPassword('');
    setError('');
  };

  const submit = async (event: Event) => {
    event.preventDefault();
    if (!pending || !password || busy) return;
    setBusy(true);
    setError('');
    const result = await login(pending.id, password, false);
    // A success reloads into the new session, so reaching here means refusal.
    setBusy(false);
    if (!result.ok) {
      setPassword('');
      setError(
        result.retryAfterSec
          ? `Too many attempts. Try again in ${Math.ceil(result.retryAfterSec / 60)} minute(s).`
          : result.error ?? 'Incorrect password',
      );
    }
  };

  return (
    <div className="text-ink">
      {showHeading && (
        <p className="border-b border-ink/5 px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink/40">
          Switch account
        </p>
      )}

      {!pending && (
        <div className="space-y-0.5">
          {accounts.map((entry) => {
            const current = entry.id === account.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => choose(entry)}
                disabled={busy}
                aria-current={current ? 'true' : undefined}
                className={`${ROW_CLASS} ${current ? '' : 'hover:bg-ink/5'}`}
              >
                <UserRound size={14} className="shrink-0 text-ink/50" />
                <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium text-ink">{entry.name}</span>
                {current && <span className="shrink-0 text-[10px] text-ink/45">Signed in</span>}
                {current && <Check size={13} className="shrink-0 text-ink/60" />}
              </button>
            );
          })}
        </div>
      )}

      {pending && (
        <form onSubmit={submit} className="space-y-2 px-2 pb-1 pt-1">
          <p className="text-[11px] text-ink/60">
            Sign in as <span className="font-semibold text-ink">{pending.name}</span>
          </p>
          <input
            ref={passwordRef}
            type="password"
            autoComplete="current-password"
            value={password}
            disabled={busy}
            aria-label={`Password for ${pending.name}`}
            placeholder="Password"
            onInput={(event) => {
              setPassword(event.currentTarget.value);
              if (error) setError('');
            }}
            className="w-full rounded-md border border-ink/20 bg-paper px-2.5 py-1.5 text-xs text-ink outline-none transition-colors placeholder:text-ink/40 focus:border-ink/50 disabled:opacity-60"
          />
          {error && <p className="text-[11px] text-error-text">{error}</p>}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPending(null);
                setPassword('');
                setError('');
              }}
              disabled={busy}
              className="rounded-md border border-ink/20 px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:bg-ink/5 disabled:opacity-50"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={!password || busy}
              className="rounded-md bg-ink px-2.5 py-1 text-[11px] font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
