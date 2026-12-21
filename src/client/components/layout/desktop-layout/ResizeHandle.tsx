import { useRef } from 'preact/hooks';
import { Separator } from '@/client/components/layout/desktop-layout/resizer/separator';
import { usePointerHover } from '@/client/hooks/ui/pointer-hover';
import { usePrefersReducedMotion } from '@/client/hooks/ui/media-query';
import { PANEL_EASING, PANEL_TRANSITION_MS } from '@/shared/lib/ui/motion';

/**
 * Hairline drag handle shared by both resizable groups in the desktop layout.
 *
 * The hover state is driven by pointer events, not `group-hover`: a CSS
 * `:hover` on a 3px separator can stay applied after the pointer has left it
 * (the browser only recomputes it on the next move, and a panel width
 * transition moves the separator under a stationary cursor). The reported
 * symptom was a line that stayed lit until the pointer was moved back over it
 * and away again.
 *
 * `open` is the panel it separates: closed, the handle collapses to 0px over
 * the same duration as the panel instead of unmounting in one frame. A 3px
 * column disappearing before the panel has moved was a small but visible jump
 * in every close.
 */
export function ResizeHandle({ open = true }: { open?: boolean }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const hovered = usePointerHover(hostRef);
  const reducedMotion = usePrefersReducedMotion();
  const duration = reducedMotion ? 0 : PANEL_TRANSITION_MS;

  return (
    <Separator
      hostRef={hostRef}
      className="relative overflow-hidden outline-none group flex justify-center cursor-col-resize z-10"
      style={{
        width: open ? '3px' : '0px',
        pointerEvents: open ? undefined : 'none',
        transition: duration > 0 ? `width ${duration}ms ${PANEL_EASING}` : 'none',
      }}
    >
      <div
        data-handle-line=""
        data-hovered={hovered ? '' : undefined}
        className={`h-full transition-all group-active:bg-ink/60 group-active:w-[3px] ${
          hovered ? 'w-[3px] bg-ink/40' : 'w-[1px] bg-ink/10'
        }`}
      />
    </Separator>
  );
}
