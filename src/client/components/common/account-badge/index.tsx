/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The signed-in account, in the sidebar footer.
 *
 * A name is shown, not an opaque avatar: the footer is the one place in the app
 * that says who this browser is acting as. It truncates rather than wrapping,
 * and the title carries the full value.
 */

import { UserRound } from 'lucide-preact';
import { useAccount, useAuthEnabled } from '@/client/hooks/ui/auth';

export function AccountBadge({ className = '', labelClassName = '' }: { className?: string; labelClassName?: string }) {
  const authEnabled = useAuthEnabled();
  const account = useAccount();
  if (!authEnabled || !account) return null;
  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1.5 text-ink/60 ${className}`}
      title={`Signed in as ${account.name}`}
      aria-label={`Signed in as ${account.name}`}
    >
      <UserRound size={14} className="shrink-0 text-ink/45" />
      <span className={`max-w-[112px] truncate text-[11px] font-medium text-ink/70 ${labelClassName}`}>{account.name}</span>
    </span>
  );
}
