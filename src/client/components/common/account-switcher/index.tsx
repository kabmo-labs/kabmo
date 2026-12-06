/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The account switcher: a roster on the footer's account control.
 *
 * Desktop opens a dropdown anchored to the badge; the phone opens a modal,
 * because a footer badge sits at the bottom edge of a drawer where an anchored
 * panel has almost no room above it and none below. Both surfaces draw the same
 * `AccountSwitchPanel`, so the roster and its password step cannot drift apart.
 *
 * The trigger is only interactive when the instance actually has an alternative
 * to offer. A one-account install keeps the plain label: a chevron that opens a
 * list with nowhere to go is decoration, not a control.
 */

import { useRef, useState } from 'preact/hooks';
import { AccountBadge } from '@/client/components/common/account-badge';
import { AnchoredMenu } from '@/client/components/common/anchored-menu';
import { Modal } from '@/client/components/common/Modal';
import { useAccount, useAccountList } from '@/client/hooks/ui/auth';
import { anchorRectOf, type AnchorRect } from '@/shared/lib/ui/menu-anchor';
import { AccountSwitchPanel } from '@/client/components/common/account-switcher/Panel';

export interface AccountSwitcherProps {
  /** The footer that hosts it decides the surface; the list is the same. */
  surface: 'menu' | 'modal';
}

export function AccountSwitcher({ surface }: AccountSwitcherProps) {
  const account = useAccount();
  const accounts = useAccountList();
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const triggerRef = useRef<HTMLSpanElement>(null);

  if (!account || accounts.length < 2) return <AccountBadge />;

  const opened = surface === 'menu' ? anchor !== null : modalOpen;

  const show = () => {
    if (surface === 'menu') {
      if (triggerRef.current) setAnchor(anchorRectOf(triggerRef.current));
      return;
    }
    setModalOpen(true);
  };

  const close = () => {
    setAnchor(null);
    setModalOpen(false);
  };

  return (
    <>
      <span ref={triggerRef} className="flex min-w-0">
        <AccountBadge onClick={() => (opened ? close() : show())} expanded={opened} />
      </span>

      {surface === 'menu' ? (
        <AnchoredMenu
          anchor={anchor}
          align="start"
          role="dialog"
          ariaLabel="Switch account"
          className="w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-ink/15 bg-paper p-1 text-xs shadow-lg"
          onClose={close}
        >
          <AccountSwitchPanel onClose={close} showHeading />
        </AnchoredMenu>
      ) : modalOpen ? (
        <Modal
          onClose={close}
          ariaLabel="Switch account"
          maxWidthClass="max-w-sm"
          header={
            <div>
              <h2 className="text-sm font-semibold text-ink">Switch account</h2>
              <p className="truncate text-[11px] text-ink/50">Signed in as {account.name}</p>
            </div>
          }
        >
          <div className="px-3 py-2">
            <AccountSwitchPanel onClose={close} />
          </div>
        </Modal>
      ) : null}
    </>
  );
}
