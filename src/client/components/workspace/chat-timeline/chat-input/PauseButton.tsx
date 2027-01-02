/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * omp 19.9.2's user pause gate, surfaced beside Stop.
 *
 * The gate freezes every agent in the child (main, subagents, advisors) before
 * its next model call or tool; work already started runs to its end. The button
 * is a pressed toggle: `paused` swaps the glyph to Play and the label to
 * Resume, so the same control releases the gate it engaged.
 */

import { Pause, Play } from 'lucide-preact';
import { ACTION_BASE, actionBox } from '@/client/components/workspace/chat-timeline/chat-input/action-base';

export interface PauseButtonProps {
  paused: boolean;
  onToggle: () => void;
  /** 32px on a phone (the touch floor's real geometry), 28px on the desktop. */
  isMobile: boolean;
  className?: string;
}

export function PauseButton({ paused, onToggle, isMobile, className = '' }: PauseButtonProps) {
  const iconSize = isMobile ? 14 : 12;
  const label = paused ? 'Resume agents' : 'Pause agents';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={paused}
      aria-label={label}
      title={label}
      className={`${ACTION_BASE} ${actionBox(isMobile)} ${className} hover:opacity-70`}
    >
      {paused
        ? <Play size={iconSize} className="text-warning-text" />
        : <Pause size={iconSize} className="text-ink/70" />}
    </button>
  );
}
