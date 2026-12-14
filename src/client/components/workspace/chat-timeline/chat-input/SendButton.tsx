import { Send } from 'lucide-preact';
import { ACTION_BASE, actionBox } from '@/client/components/workspace/chat-timeline/chat-input/action-base';

export interface SendButtonProps {
  onSend: () => void;
  sendDisabled: boolean;
  /** True while a run is in flight: the same control queues a follow-up. */
  inFlight: boolean;
  /** 32px on a phone (the touch floor's real geometry), 28px on the desktop. */
  isMobile: boolean;
  className?: string;
}

/**
 * The composer's Send control. On a desktop it stays in the toolbar. On a
 * phone it owns the toolbar's bottom-right corner while idle; while a run is
 * in flight Stop takes that corner and Send moves to the draft row's right
 * slot (where Stop used to sit), so a follow-up is still one thumb tap away.
 *
 * ICON-ONLY: no plate, no fill, no shadow. The colour lives on the glyph and
 * must sit ON THE SVG — the icon mode's paint rule is stated on `svg.lucide`
 * at (0,2,1) and beats a single utility, so `authorColourRules` keys on
 * `svg[class~="text-info-text"]` to keep the token. On the button the glyph
 * would take the mode's hashed hue.
 *
 * `-text` is the palette's signal solved to 4.5:1 against paper and canvas;
 * the raw `text-info` measures 1.94:1 on the worst palettes, under the 3:1
 * graphic floor for a 12px glyph. Monochrome still paints the glyph ink — its
 * pass is (0,5,1) and outranks the utility — so the hue survives only in the
 * colour mode, which is the mode that asks for chroma.
 *
 * Hover is opacity, never a background. `disabled:hover` re-states the resting
 * opacity because `:hover` matches a disabled button too — without it,
 * pointing at a barred Send would brighten it.
 */
export function SendButton({ onSend, sendDisabled, inFlight, isMobile, className = '' }: SendButtonProps) {
  const iconSize = isMobile ? 14 : 12;
  return (
    <button
      type="button"
      onClick={onSend}
      disabled={sendDisabled}
      className={`${ACTION_BASE} ${actionBox(isMobile)} ${className} hover:opacity-70 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:opacity-40`}
      title={inFlight ? 'Queue follow-up message' : 'Send message'}
      aria-label={inFlight ? 'Queue follow-up message' : 'Send message'}
    >
      <Send size={iconSize} className="ml-px text-info-text" />
    </button>
  );
}
