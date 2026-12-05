import { Info, Keyboard, Settings, Smartphone } from 'lucide-preact';
import packageJson from '@/../package.json';
import type { ShellDownload } from '@/client/hooks/ui/updates/shell-download';
import { ShellUpdateButton } from '@/client/components/common/shell-update-button';
import { AccountBadge } from '@/client/components/common/account-badge';
import { SignOutButton } from '@/client/components/common/SignOutButton';
import { useAccountCount } from '@/client/hooks/ui/auth';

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
 * Version and the update pill sit beside About while more than one account can
 * sign in. With only the root account they stay on the right, which is the
 * layout this strip shipped with.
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
  const multiAccount = useAccountCount() > 1;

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

  const versionInfo = (
    <div className="flex shrink-0 items-center gap-2">
      <span className="hidden font-mono text-[10px] text-ink/40 @[320px]:inline">v{packageJson.version}</span>
      {updateAvailable && (
        <button
          type="button"
          onClick={onUpdateClick}
          className="px-2 py-0.5 rounded-full border border-ink/20 text-[10px] font-semibold text-ink hover:border-ink/40"
        >
          update
        </button>
      )}
    </div>
  );

  return (
    <div className="@container min-h-10 px-3 py-1.5 border-t border-ink/10 flex flex-nowrap items-center justify-between gap-1 text-ink/60 shrink-0">
      <div className="flex min-w-0 items-center gap-1">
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
        {onMobileToggle && (
          <button
            type="button"
            onClick={onMobileToggle}
            title="Switch to mobile view"
            aria-label="Switch to mobile view"
            className="p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors"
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
        {multiAccount && versionInfo}
      </div>
      <div className="flex min-w-0 shrink-0 items-center gap-2">
        <AccountBadge labelClassName="hidden @[420px]:inline" />
        <SignOutButton size={16} className="p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors" />
        {!multiAccount && versionInfo}
      </div>
    </div>
  );
}
