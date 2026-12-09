import { Info, Keyboard, Settings, Smartphone } from 'lucide-preact';
import { FooterVersionInfo } from '@/client/components/common/footer-version';
import { CONTROL_BOX, CONTROL_GLYPH_PX } from '@/client/lib/ui/control-plate';
import type { ShellDownload } from '@/client/hooks/ui/updates/shell-download';
import { ShellUpdateButton } from '@/client/components/common/shell-update-button';
import { AccountSwitcher } from '@/client/components/common/account-switcher';
import { SignOutButton } from '@/client/components/common/SignOutButton';

export interface SessionSidebarFooterProps {
  onSettings: () => void;
  /** The shortcut sheet: every chord this build answers to. */
  onKeyBindings: () => void;
  onInfo: () => void;
  updateAvailable?: boolean;
  onUpdateClick?: () => void;
  /** The native-shell artifact to offer, or null. */
  shellDownload?: ShellDownload | null;
  onMobileToggle?: () => void;
  /** The collapsed FOOTER DOCK's face: only the Settings mark. */
  compact?: boolean;
}

/**
 * The sidebar's bottom strip: Kabmo-wide actions, the signed-in account, and
 * the version. Sign out lives here rather than in the top navbar.
 *
 * Version and the update pill sit immediately right of About, the control that
 * opens the build's own dialog, at every account count.
 */
export function SessionSidebarFooter({
  onSettings,
  onKeyBindings,
  onInfo,
  onMobileToggle,
  updateAvailable,
  onUpdateClick,
  shellDownload,
  compact = false,
}: SessionSidebarFooterProps) {
  const settingsButton = (
    <button
      type="button"
      onClick={onSettings}
      title="Settings"
      aria-label="Settings"
      className="p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors"
    >
      <Settings size={16} />
    </button>
  );

  if (compact) {
    return <div className="flex h-full items-center justify-center text-ink/60">{settingsButton}</div>;
  }



  return (
    <div className="@container/footer min-h-10 px-3 py-1.5 border-t border-ink/10 flex flex-nowrap items-center justify-between gap-1 text-ink/60 shrink-0">
      <div className="flex shrink-0 items-center gap-1">
        {settingsButton}
        <button
          type="button"
          onClick={onKeyBindings}
          title="Keyboard shortcuts"
          aria-label="Keyboard shortcuts"
          className="p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors"
        >
          <Keyboard size={16} />
        </button>
        {shellDownload && <ShellUpdateButton download={shellDownload} variant="icon" />}
        {/* Dev-only, and the first thing to leave a footer that cannot hold
            the version, the update offer and the account name together. */}
        {onMobileToggle && (
          <button
            type="button"
            onClick={onMobileToggle}
            title="Switch to mobile view"
            aria-label="Switch to mobile view"
            className="hidden @[300px]/footer:inline p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors"
          >
            <Smartphone size={16} />
          </button>
        )}
        <button
          type="button"
          onClick={onInfo}
          title="About Kabmo"
          aria-label="About Kabmo"
          className="p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors"
        >
          <Info size={16} />
        </button>
        <FooterVersionInfo updateAvailable={updateAvailable} onUpdateClick={onUpdateClick} />
      </div>
      <div className="flex min-w-0 items-center gap-1.5">
        <AccountSwitcher surface="menu" />
        {/* The desktop control plate, not a `p-1` glyph box: the left bar's
            44px toggle ends 4px inside the card's 1px border (centre 27px from
            the card edge), and a 28px box at this row's `px-3` lands on that
            same 27px — the header and footer trailing controls read as one
            column. A 24px box sat 2px to the left of it. */}
        <SignOutButton
          size={CONTROL_GLYPH_PX.desktop}
          className={`${CONTROL_BOX.desktop} shrink-0 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors`}
        />
      </div>
    </div>
  );
}
