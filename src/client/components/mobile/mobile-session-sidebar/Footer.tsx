import { Info, Keyboard, Monitor, Settings } from 'lucide-preact';
import packageJson from '@/../package.json';
import type { ShellDownload } from '@/client/hooks/ui/updates/shell-download';
import { ShellUpdateButton } from '@/client/components/common/shell-update-button';
import { AccountBadge } from '@/client/components/common/account-badge';
import { SignOutButton } from '@/client/components/common/SignOutButton';
import { useAccountCount } from '@/client/hooks/ui/auth';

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

  const versionInfo = (
    <div className="flex shrink-0 items-center gap-2">
      <span className="font-mono text-[10px] text-ink/40">v{packageJson.version}</span>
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
    <div
      className="@container px-3 pt-3 border-t border-ink/10 flex flex-nowrap items-center justify-between gap-2 flex-shrink-0 bg-canvas text-xs text-ink/60"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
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
        {multiAccount && versionInfo}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <AccountBadge labelClassName="hidden @[600px]:inline" />
        <SignOutButton size={16} className="p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors" />
        {!multiAccount && versionInfo}
      </div>
    </div>
  );
}
