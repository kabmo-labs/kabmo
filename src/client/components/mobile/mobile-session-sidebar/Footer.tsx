import { Info, Keyboard, Monitor, Settings } from 'lucide-preact';
import { FooterVersionInfo } from '@/client/components/common/footer-version';
import type { ShellDownload } from '@/client/hooks/ui/updates/shell-download';
import { ShellUpdateButton } from '@/client/components/common/shell-update-button';
import { AccountSwitcher } from '@/client/components/common/account-switcher';
import { SignOutButton } from '@/client/components/common/SignOutButton';

interface MobileSessionFooterProps {
  onSettings: () => void;
  onKeyBindings: () => void;
  onAbout: () => void;
  updateAvailable?: boolean;
  onUpdateClick?: () => void;
  shellDownload?: ShellDownload | null;
  onDesktopToggle?: () => void;
}

/** The mobile drawer's footer: navigation actions, account and sign out. */
export function MobileSessionFooter({
  onSettings,
  onKeyBindings,
  onAbout,
  updateAvailable,
  onUpdateClick,
  onDesktopToggle,
  shellDownload,
}: MobileSessionFooterProps) {
  // No `bg-canvas` on the footer row for the same reason the drawer title row
  // carries none: in the floating chrome this row lives inside its own CARD
  // (`[data-mobile-drawer-card='footer']`), whose fill is `--float-surface`.
  // An opaque canvas row painted over that card made the footer darker than the
  // header and the session-list card in the classic surface (measured
  // `rgb(33,37,43)` against the cards' `rgb(40,44,52)`). Under the glass
  // surface the well rule already hid it, so this is the classic fix.
  return (
    <div
      className="@container/footer px-3 border-t border-ink/10 flex flex-nowrap items-center justify-between gap-2 flex-shrink-0 text-xs text-ink/60"
      style={{
        // The mirror of the drawer's title card, and the SAME height: `3.5rem`
        // plus the bottom inset, exactly what the header reserves at the top.
        // The floating chrome shrinks both cards to 40px through these
        // variables, so the two ends of the drawer read as one frame.
        height: 'var(--mobile-drawer-footer-height, calc(3.5rem + var(--kabmo-safe-bottom)))',
        paddingBottom: 'var(--mobile-drawer-footer-padding-bottom, var(--kabmo-safe-bottom))',
      }}
    >
      {/* The action labels follow the room LEFT after the account cluster, not
          the window: the account name keeps its width, and the labels disappear
          first. `min-w-min` keeps the optional version stamp from being squeezed. */}
      <div className="flex min-w-min flex-1 items-center gap-1">
        <div className="@container flex min-w-0 flex-1 items-center gap-1">
          <button
            type="button"
            onClick={onSettings}
            title="Settings"
            aria-label="Settings"
            className="flex shrink-0 items-center space-x-1 p-1 rounded hover:text-ink hover:bg-ink/5 transition-colors"
          >
            <Settings size={14} />
            <span className="hidden @[390px]:inline">Settings</span>
          </button>
          <button
            type="button"
            onClick={onKeyBindings}
            title="Keyboard shortcuts"
            aria-label="Keyboard shortcuts"
            className="flex shrink-0 items-center space-x-1 p-1 rounded hover:text-ink hover:bg-ink/5 transition-colors"
          >
            <Keyboard size={14} />
            <span className="hidden @[390px]:inline">Keys</span>
          </button>
          {shellDownload && <ShellUpdateButton download={shellDownload} variant="label" />}
          {onDesktopToggle && (
            <button
              type="button"
              onClick={onDesktopToggle}
              title="Switch to desktop view"
              aria-label="Switch to desktop view"
              className="flex shrink-0 items-center space-x-1 p-1 rounded hover:text-ink hover:bg-ink/5 transition-colors"
            >
              <Monitor size={14} />
              <span className="hidden @[390px]:inline">Desktop</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAbout}
            title="About Kabmo"
            aria-label="About Kabmo"
            className="flex shrink-0 items-center space-x-1 p-1 rounded hover:text-ink hover:bg-ink/5 transition-colors"
          >
            <Info size={14} />
            <span className="hidden @[390px]:inline">About</span>
          </button>
          {/* Immediately right of About, inside the measured action row, so the
              stamp and update offer sit beside the control they describe. Their
              own breakpoints read the named `footer` container, not this row. */}
          <FooterVersionInfo updateAvailable={updateAvailable} onUpdateClick={onUpdateClick} />
        </div>
      </div>

      <div className="flex min-w-0 items-center gap-1">
        {/* The account is the priority at every width: below the label
            breakpoint the action labels disappear, while this name stays and
            truncates instead. */}
        <AccountSwitcher surface="modal" />
        <SignOutButton
          size={16}
          className="shrink-0 p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors"
        />
      </div>
    </div>
  );
}
