import { Square } from 'lucide-preact';
import { ACTION_BASE, actionBox } from '@/client/components/workspace/chat-timeline/chat-input/action-base';

export interface StopButtonProps {
  onStop?: () => void;
  /** 32px on a phone (the touch floor's real geometry), 28px on the desktop. */
  isMobile: boolean;
  className?: string;
}

/**
 * The square that ends a run. It has two hosts, one per layout: the desktop
 * action cluster, and the phone's draft row — right of the textarea, above
 * Send, the slot the mic left so Stop is reachable with the same thumb that
 * stops the recording.
 *
 * ICON-ONLY: no plate, no fill, no shadow. The colour lives on the glyph and
 * must sit ON THE SVG — the icon mode's paint rule is stated on `svg.lucide`
 * at (0,2,1) and beats a single utility, so `authorColourRules` keys on
 * `svg[class~="text-error-text"]` to keep the token. On the button the glyph
 * would take the mode's hashed hue.
 *
 * `-text` is the palette's signal solved to 4.5:1 against paper and canvas;
 * the raw `text-error` measures 2.73:1 on the worst palettes, under the 3:1
 * graphic floor for a 12px glyph. Monochrome still paints the square ink —
 * its pass is (0,5,1) and outranks the utility — so the hue survives only in
 * the colour mode, which is the mode that asks for chroma.
 *
 * Hover is opacity, never a background: a `hover:bg-*` would put the
 * rectangle back on hover and the control would read as a button again.
 */
export function StopButton({ onStop, isMobile, className = '' }: StopButtonProps) {
  const iconSize = isMobile ? 14 : 12;

  return (
    <button
      type="button"
      onClick={onStop}
      className={`${ACTION_BASE} ${actionBox(isMobile)} ${className} hover:opacity-70`}
      title="Stop generation"
      aria-label="Stop generation"
    >
      <Square size={iconSize} className="fill-current text-error-text" />
    </button>
  );
}
