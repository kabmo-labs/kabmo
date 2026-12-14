import { X } from 'lucide-preact';
import { BrandWordmark } from '@/client/components/common/brand-wordmark';
import { CONTROL_BOX } from '@/client/lib/ui/control-plate';
import { ServerControl } from '@/client/components/common/server-control';
import type { VisibilityMenuSurfaceProps } from '@/client/hooks/ui/visibility-menu-trigger';
import { dragRegionProps } from '@/client/lib/desktop/titlebar';
import { phoneRowStyle } from '@/client/lib/ui/phone-row';

/**
 * The session drawer's title bar.
 *
 * Two controls on the right, and the second one is why this row exists in the
 * shape it does:
 *
 * - the **server chip** — which server this window is on, drawn as the
 *   server's label with its status dot like the desktop navbar. A PHONE puts
 *   its server control here rather than in the chat header because this row has
 *   the room and that one does not: measured at 390px with a password set, the
 *   chat header has ~100px spare while the session title is the one thing that
 *   may give up width, and adding 40px there left the title 49px. This row has
 *   ~158px spare; the label is capped so the row keeps its view name.
 * - the **close** button.
 *
 * The chip is also what a DESKTOP shell window narrowed below the layout
 * breakpoint relies on: it renders the phone layout, so its navbar — and the
 * server control in it — is gone, and this is the only surface left.
 *
 * `viewLabel` says what the drawer is showing (Sessions, or a panel's name), so
 * the chip is available in every view the drawer has.
 */
export function MobileSessionHeader({
  onClose,
  viewLabel = 'Sessions',
  menuProps,
}: {
  onClose: () => void;
  viewLabel?: string;
  /** The drawer's right-click surface: a long press opens the panel switch. */
  menuProps?: VisibilityMenuSurfaceProps;
}) {
  // NO `bg-canvas` on the title row, deliberately. Under the glass surface the
  // canvas well rule (`[data-surface="glass"] .app-window .bg-canvas`, (0,6,0))
  // outbids the floating card's fill (0,4,1), so a canvas row made this header
  // card transparent while the session-list card beside it painted
  // `--glass-card`. Without the class the card marker owns the fill in the
  // floating chrome, and the drawer root's own canvas shows through in the flat
  // chrome — the same pixel either way.
  return (
    <div 
      data-mobile-drawer-chrome=""
      data-mobile-drawer-card="header"
      className="border-b border-ink/10 flex items-center justify-between px-3 flex-shrink-0 titlebar-drag-region select-none"
      {...dragRegionProps()}
      {...menuProps}
      style={{
        // `px-3`, the toolbar's own inset: the wordmark above and the New
        // Session button below share one left edge, which the header's old
        // 14px did not — and the SHELL's own inset, because a desktop shell
        // window narrowed past the layout breakpoint shows this drawer, whose
        // wordmark would otherwise sit under macOS's traffic lights. The row's
        // height, notch and window insets are the ONE phone-row fact
        // (`lib/ui/phone-row`), so this drawer cannot drift from the chat
        // header it is opened from.
        ...phoneRowStyle(),
        // In the floating chrome this header is one CARD beside the two other
        // drawer cards, and it must be exactly as tall as the chat header's
        // cards (2.5rem). The notch moves to the drawer root's padding there,
        // because a 40px card cannot carry a 47px inset. Classic keeps the
        // phone-row height and inset through the fallbacks.
        height:
          'var(--mobile-drawer-header-height, calc(3.5rem + env(safe-area-inset-top, 0px)))',
        paddingTop: 'var(--mobile-drawer-header-padding-top, env(safe-area-inset-top, 0px))',
      }}
    >
      <div className="flex items-center space-x-2.5 titlebar-no-drag min-w-0">
        <span className="font-bold text-sm tracking-tight flex items-center flex-shrink-0">
          <BrandWordmark className="text-[16px]" glow />
        </span>
        <span className="text-ink/25 text-xs select-none flex-shrink-0">/</span>
        <span className="text-[11px] font-semibold text-ink/60 uppercase tracking-wider font-mono truncate">{viewLabel}</span>
      </div>

      <div className="flex items-center gap-1 titlebar-no-drag flex-shrink-0">
        {/* Draws nothing in a browser: `ServerControl` hides itself when no
            native host is present, which is the same rule the desktop navbar
            follows rather than a second one stated here. */}
        <ServerControl variant="chip" />
        <button
          type="button"
          onClick={onClose}
          className={`${CONTROL_BOX.mobile} rounded-xl hover:bg-ink/5 active:bg-ink/10 text-ink transition-colors cursor-pointer`}
          title="Close sidebar"
          aria-label="Close sidebar"
        >
          <X size={19} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
