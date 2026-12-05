import { Info, Keyboard, Monitor, Settings } from 'lucide-preact';
import { FooterVersionInfo } from '@/client/components/common/footer-version';
import type { ShellDownload } from '@/client/hooks/ui/updates/shell-download';
import { ShellUpdateButton } from '@/client/components/common/shell-update-button';
import { AccountBadge } from '@/client/components/common/account-badge';
import { SignOutButton } from '@/client/components/common/SignOutButton';
import { useAccountCount } from '@/client/hooks/ui/auth';
import { safeBottom } from '@/client/lib/ui/safe-area';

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
  const multiAccount = useAccountCount() > 1;



  // No `bg-canvas` on the footer row for the same reason the drawer title row
  // carries none: in the floating chrome this row lives inside its own CARD
  // (`[data-mobile-drawer-card='footer']`), whose fill is `--float-surface`.
  // An opaque canvas row painted over that card made the footer darker than the
  // header and the session-list card in the classic surface (measured
  // `rgb(33,37,43)` against the cards' `rgb(40,44,52)`). Under the glass
  // surface the well rule already hid it, so this is the classic fix.
  return (
    <div
      className="@container px-3 pt-3 border-t border-ink/10 flex flex-nowrap items-center justify-between gap-2 flex-shrink-0 text-xs text-ink/60"
      style={{ paddingBottom: safeBottom('0.75rem') }}
    >
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button"
          onClick={onSettings}
          title="Settings"
          aria-label="Settings"
          className="flex shrink-0 items-center space-x-1 p-1 rounded hover:text-ink hover:bg-ink/5 transition-colors"
        >
          <Settings size={14} />
          <span className="hidden @[600px]:inline">Settings</span>
        </button>
        <button
          type="button"
          onClick={onKeyBindings}
          title="Keyboard shortcuts"
          aria-label="Keyboard shortcuts"
          className="flex shrink-0 items-center space-x-1 p-1 rounded hover:text-ink hover:bg-ink/5 transition-colors"
        >
          <Keyboard size={14} />
          <span className="hidden @[600px]:inline">Keys</span>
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
            <span className="hidden @[600px]:inline">Desktop</span>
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
          <span className="hidden @[600px]:inline">About</span>
        </button>
        {multiAccount && <FooterVersionInfo updateAvailable={updateAvailable} onUpdateClick={onUpdateClick} />}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <AccountBadge labelClassName="hidden @[600px]:inline" />
        <SignOutButton size={16} className="p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors" />
        {!multiAccount && <FooterVersionInfo updateAvailable={updateAvailable} onUpdateClick={onUpdateClick} />}
      </div>
    </div>
  );
}
