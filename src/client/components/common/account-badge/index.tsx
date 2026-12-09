/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The signed-in account, in the sidebar footer.
 *
 * The signed-in account, as the account switcher's trigger — a real button, not
 * a clickable span, so the keyboard and assistive tech see the control the
 * chevron advertises. It is only rendered when there is another account to
 * switch to; a one-account install shows neither this mark nor the name.
 */

import { ChevronDown, UserRound } from 'lucide-preact';
import { useAccount, useAuthEnabled } from '@/client/hooks/ui/auth';

interface AccountBadgeProps {
  onClick: () => void;
  expanded: boolean;
}

export function AccountBadge({ onClick, expanded }: AccountBadgeProps) {
  const authEnabled = useAuthEnabled();
  const account = useAccount();
  if (!authEnabled || !account) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      title={`Signed in as ${account.name}. Switch account`}
      aria-label={`Signed in as ${account.name}. Switch account`}
      className="inline-flex min-w-0 items-center gap-1.5 rounded px-0.5 py-1 text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink cursor-pointer"
    >
      <UserRound size={16} className="shrink-0 text-ink/45" />
      <span className="min-w-0 max-w-[112px] truncate text-[11px] font-medium text-ink/70">{account.name}</span>
      <ChevronDown size={11} className="shrink-0 text-ink/40" />
    </button>
  );
}
