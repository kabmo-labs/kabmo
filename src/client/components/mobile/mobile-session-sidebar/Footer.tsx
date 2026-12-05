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
      className="px-3 pt-3 border-t border-ink/10 flex flex-col gap-1.5 flex-shrink-0 bg-canvas text-xs text-ink/60"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="flex items-center justify-between gap-2">
        <AccountBadge />
        <div className="flex shrink-0 items-center gap-2">
          <SignOutButton size={16} className="p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors" />
          {!multiAccount && versionInfo}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={onSettings}
          className="flex items-center space-x-1 hover:text-ink transition-colors"
        >
          <Settings size={14} />
          <span>Settings</span>
        </button>
        <button
          type="button"
          onClick={onKeyBindings}
          className="flex items-center space-x-1 hover:text-ink transition-colors"
        >
          <Keyboard size={14} />
          <span>Keys</span>
        </button>
        {shellDownload && <ShellUpdateButton download={shellDownload} variant="label" />}
        {onDesktopToggle && (
          <button
            type="button"
            onClick={onDesktopToggle}
            className="flex items-center space-x-1 hover:text-ink transition-colors"
            title="Switch to desktop view"
          >
            <Monitor size={14} />
            <span>Desktop</span>
          </button>
        )}
        <button
          type="button"
          onClick={onAbout}
          className="flex items-center space-x-1 hover:text-ink transition-colors"
        >
          <Info size={14} />
          <span>About</span>
        </button>
        {multiAccount && versionInfo}
      </div>
    </div>
  );
}
