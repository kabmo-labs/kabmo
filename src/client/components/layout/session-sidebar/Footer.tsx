import { Info, Keyboard, Settings, Smartphone } from 'lucide-preact';
import packageJson from '@/../package.json';
import type { ShellDownload } from '@/client/hooks/ui/updates/shell-download';
import { ShellUpdateButton } from '@/client/components/common/shell-update-button';

export interface SessionSidebarFooterProps {
  onSettings: () => void;
  /** The shortcut sheet: every chord this build answers to. */
  onKeyBindings: () => void;
  onInfo: () => void;
  updateAvailable?: boolean;
  onUpdateClick?: () => void;
  /** The native-shell artifact to offer, or null. Set inside a shell (an update) or on an Android browser (an install). */
  shellDownload?: ShellDownload | null;
  /**
   * Switch the app to the phone layout for this page session only.
   *
   * It lives here, not in the top navbar, because the phone's own footer draws
   * the mirror control ("Desktop") in the same slot: one switch, one position on
   * both layouts. Dev-only — `App` passes it only outside a production build.
   */
  onMobileToggle?: () => void;
  /**
   * The collapsed FOOTER DOCK's face: only the Settings mark, so the strip fits
   * the rail's 44px card. Hovering (or focusing) that dock expands it to the
   * full strip. The row is the same component either way, so the controls can
   * never drift between the dock and the open column.
   */
  compact?: boolean;
}

/**
 * The sidebar's bottom strip.
 *
 * Settings and Info are real `<button>`s carrying an `aria-label`, not bare
 * `<svg onClick>` glyphs. A clickable icon with no role and no name is
 * unreachable by keyboard and invisible to assistive tech — the same rule the
 * editor and diff toolbars already follow (AGENTS.md: "a bare `<svg onClick>`
 * is unreachable by keyboard"). It is also what lets a browser spec address
 * these controls by role and name instead of by their position in the DOM.
 */
export function SessionSidebarFooter({ onSettings, onKeyBindings, onInfo, onMobileToggle, updateAvailable, onUpdateClick, shellDownload, compact = false }: SessionSidebarFooterProps) {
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
    // The dock's 44px face. It is the SAME Settings button, not a second copy:
    // the collapsed dock's mark and the open strip's first control must agree.
    return <div className="flex h-full items-center justify-center text-ink/60">{settingsButton}</div>;
  }

  return (
    <div className="h-10 px-3 border-t border-ink/10 flex items-center justify-between text-ink/60 shrink-0">
      <div className="flex space-x-1">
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
        <button
          type="button"
          onClick={onInfo}
          title="About Kabmo"
          aria-label="About Kabmo"
          className="p-1 rounded hover:text-ink hover:bg-ink/5 cursor-pointer transition-colors"
        >
          <Info size={16} />
        </button>
        {shellDownload && (
          // Next to About. Two reasons to be here, and the label says which:
          // an installed shell that is behind (an update), or an Android browser
          // whose reader may not know the shell exists (an install). A desktop
          // browser and an iOS browser get neither — see `useShellDownload`.
          //
          // A desktop shell that reported its architecture gets a BUTTON: the
          // shell installs the artifact itself, and a link there would be a file
          // in Downloads instead of an updated app.
          <ShellUpdateButton download={shellDownload} variant="icon" />
        )}
        {onMobileToggle && (
          // After the shell offer, which is the phone footer's own order
          // (About · shell · Desktop): one strip, one sequence, so the layout
          // switch keeps its place when the layout changes under it.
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
      </div>
      <div className="flex items-center gap-2">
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
    </div>
  );
}
