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
 *
 * Without `onClick` it is a label. With one it is the account switcher's
 * trigger — a real button, not a clickable span, so the keyboard and assistive
 * tech see the control the chevron advertises.
 */

import { ChevronDown, UserRound } from 'lucide-preact';
import { useAccount, useAuthEnabled } from '@/client/hooks/ui/auth';

interface AccountBadgeProps {
  onClick?: () => void;
  expanded?: boolean;
}

export function AccountBadge({ onClick, expanded }: AccountBadgeProps) {
  const authEnabled = useAuthEnabled();
  const account = useAccount();
  if (!authEnabled || !account) return null;

  const content = (
    <>
      <UserRound size={16} className="shrink-0 text-ink/45" />
      <span className="min-w-0 max-w-[112px] truncate text-[11px] font-medium text-ink/70">{account.name}</span>
      {onClick && <ChevronDown size={11} className="shrink-0 text-ink/40" />}
    </>
  );

  if (!onClick) {
    return (
      <span
        className="inline-flex min-w-0 items-center gap-1.5 text-ink/60"
        title={`Signed in as ${account.name}`}
        aria-label={`Signed in as ${account.name}`}
      >
        {content}
      </span>
    );
  }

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
      {content}
    </button>
  );
}
