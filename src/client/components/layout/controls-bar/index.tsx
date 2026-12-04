/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The controls bar: server, plugin slots, reload, context, sign-out, the right
 * side's toggle and the shell's page-drawn window controls.
 *
 * It spans the RIGHT panel's width (`data-float-bar="controls"`) and is its own
 * card, separate from the session title. The bar is a drag handle; the cluster
 * inside it says `titlebar-no-drag` (on `HeaderControls` itself), because
 * `app-region` inherits and a drag handle would swallow every click.
 */

import { useRef, useState } from 'preact/hooks';
import type { TargetedMouseEvent } from 'preact';
import { HeaderControls } from '@/client/components/common/header-controls';
import { ServerControl } from '@/client/components/common/server-control';
import { VisibilityMenu, type MenuAnchor } from '@/client/components/layout/VisibilityMenu';
import { useHeaderEntries } from '@/client/components/common/header-panel-buttons/entries';
import { navbarControlItems, useNavbarControls } from '@/client/hooks/ui/navbar-controls';
import { titlebarPaddingRight } from '@/shared/lib/ui/titlebar';
import { dragRegionProps } from '@/client/lib/desktop/titlebar';

export function ControlsBar({
  sessionId,
  showRightSide,
  onToggleRightSide,
}: {
  sessionId?: string | null;
  showRightSide: boolean;
  onToggleRightSide: () => void;
}) {
  const { hidden, setHidden } = useNavbarControls();
  // Resolved here ONCE: the row and the menu are two halves of one answer, so
  // a plugin that adds a control adds its menu row in the same render.
  const headerEntries = useHeaderEntries('desktop');
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const openMenu = (event: TargetedMouseEvent<HTMLElement>) => {
    event.preventDefault();
    const rect = barRef.current?.getBoundingClientRect();
    setMenuAnchor({
      top: rect?.top ?? 0,
      bottom: rect?.bottom ?? 0,
      left: rect?.left ?? event.clientX,
      right: rect?.right ?? event.clientX,
    });
  };

  return (
    <div
      ref={barRef}
      data-float-bar="controls"
      onContextMenu={openMenu}
      className="relative flex h-10 items-center justify-end gap-1 titlebar-drag-region select-none"
      {...dragRegionProps()}
      style={{ paddingRight: titlebarPaddingRight('0.25rem') }}
    >
      <ServerControl variant="nav" />
      <HeaderControls
        layout="desktop"
        sessionId={sessionId ?? null}
        showRightPanel={showRightSide}
        onToggleRightPanel={onToggleRightSide}
        entries={headerEntries}
        hidden={hidden}
      />

      {menuAnchor ? (
        <VisibilityMenu
          anchor={menuAnchor}
          title="Navbar"
          align="right"
          items={navbarControlItems(headerEntries.inline).map((item) => ({ ...item, removable: true }))}
          hidden={hidden}
          onToggle={setHidden}
          onClose={() => setMenuAnchor(null)}
        />
      ) : null}
    </div>
  );
}
