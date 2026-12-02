/** The muted ink ladder, plus the one step that clears AA. */

import type { ThemePalette } from '@kabmo-labs/kabmo-app-contracts/theme';
import { mixHex, parseHexColor, relativeLuminance } from '@/shared/lib/theme/color';

/** The fifteen steps, lightest first. On the RAW ramp the number IS the
 *  percentage of ink over the paper (`--theme-ink-40`). The text utility of the
 *  same name reads the solved ramp (`--theme-text-40`) instead, so a low rung
 *  used as a word is clamped to the palette's AA floor. */
export const MUTED_STEPS = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90] as const;

/** The lightest step that clears AA on the default palette: `/65` at 5.65:1.
 *  `/60` is 4.74:1, so the boundary sits where it is needed, not safely above it. */
export const TEXT_CONTRAST_FLOOR = 65;

/**
 * Alpha levels a signal chip uses as a background (`bg-error/10` and friends).
 *
 * The chip moves its ground TOWARD the signal, so contrast solved against the
 * paper alone does not hold on it: measured, `paper`'s error is 5.03:1 on the
 * page but 4.33:1 on its own 10% tint, and `one-dark-pro-soft`'s is 4.38 then
 * 3.87. The solver has to treat every one of these as a surface.
 */
export const SIGNAL_TINT_STEPS = [5, 10, 15, 20, 25] as const;

/**
 * Strength of the inline-code chip's fill, as a percentage of ink over paper.
 *
 * The chip is SOLVED, not an alpha: `color-mix(… 8%, transparent)` composites
 * with whatever is painted behind the chip, so a hovered block's tint showed
 * through it and the code changed colour mid-hover (measured on a real session
 * in the browser: the same `/Applications/Obsidian.app` chip read `#e4e9ed` at
 * rest and `#dce2e5` with the hover tint behind it). An opaque value also pins
 * the contrast between the code and its chip, which an alpha cannot.
 */
export const CODE_FILL_PERCENT = 8;

/** AA for small text. Named so the floor above can be read as a contrast. */
export const MUTED_CONTRAST_FLOOR = 4.5;

/** Step of the mix search: fine enough that the solver lands on the target. */
const MIX_STEP = 0.005;

/** WCAG contrast between two hex colours. */
export function contrastBetween(a: string, b: string): number {
  const [high, low] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** The contrast a text colour reaches on the WORSE of the two surfaces. */
export function worstTextContrast(color: string, palette: ThemePalette): number {
  const worst = Math.min(
    contrastBetween(color, palette.paper),
    contrastBetween(color, palette.canvas),
  );
  return Number.isFinite(worst) ? worst : 0;
}

export interface InkScale {
  /** Full-strength ink: the palette's own `ink`. */
  ink: string;
  /** The fifteen steps, lightest first. Each is the ink at that percentage. */
  ladder: readonly string[];
  /**
   * The same fifteen rungs solved for TEXT: a rung below this palette's AA
   * floor is replaced by `muted`. Icons and separators keep `ladder`, so the
   * decorative ramp's shape survives while a word cannot fall under AA.
   */
  textLadder: readonly string[];
  /** The lightest step that clears AA on both surfaces; the OS shells read it. */
  muted: string;
  /** The inline-code chip's fill: opaque ink over this palette's paper. */
  codeFill: string;
}

/** Cached per palette object, so a render pass costs no arithmetic. */
const cache = new WeakMap<ThemePalette, InkScale>();

/** Not `color-mix`: the OS shells cannot read one. Not solved for contrast
 *  either — `/20` is a separator at 1.45:1. */
export function inkScale(palette: ThemePalette): InkScale {
  const cached = cache.get(palette);
  if (cached) return cached;

  const ladder = MUTED_STEPS.map((step) => mixHex(palette.paper, palette.ink, step / 100));

  // Nothing below the ink qualifies on `solarized-light` (ink 4.85:1), so that
  // palette's muted level IS its ink rather than a value that only looks legal.
  const muted =
    ladder.find((color) => worstTextContrast(color, palette) >= MUTED_CONTRAST_FLOOR) ??
    palette.ink;

  const scale: InkScale = {
    ink: palette.ink,
    ladder,
    // Below the floor every rung resolves to the same legal level. Collapsing
    // there is not a style choice: once a rung must clear 4.5:1, the palette's
    // headroom is what limits the number of distinct legal steps.
    textLadder: ladder.map((color) => (worstTextContrast(color, palette) >= MUTED_CONTRAST_FLOOR ? color : muted)),
    muted,
    // Opaque: the paper base is what makes the chip independent of its backdrop.
    codeFill: mixHex(palette.paper, palette.ink, CODE_FILL_PERCENT / 100),
  };
  cache.set(palette, scale);
  return scale;
}

/** Muted text for an inverted surface. Measured, `text-canvas/60` on `bg-ink`
 *  reads 2.91:1 on `solarized-light`, so this is solved rather than alphas. */
export function onInkTextColor(palette: ThemePalette): string {
  if (!parseHexColor(palette.canvas)) return palette.canvas;
  if (contrastBetween(palette.canvas, palette.ink) >= MUTED_CONTRAST_FLOOR) return palette.canvas;
  for (let ratio = MIX_STEP; ratio <= 1; ratio += MIX_STEP) {
    // Toward WHITE on a light palette and BLACK on a dark one: the text must
    // move AWAY from the ink surface it is painted on.
    const extreme = palette.variant === 'dark' ? '#000000' : '#ffffff';
    const mixed = mixHex(palette.canvas, extreme, ratio);
    if (contrastBetween(mixed, palette.ink) >= MUTED_CONTRAST_FLOOR) return mixed;
  }
  return palette.canvas;
}

/** The five signal slots the UI also prints as words. */
export type SignalSlot = 'error' | 'success' | 'info' | 'warning' | 'meta';

export const SIGNAL_SLOTS: readonly SignalSlot[] = ['error', 'success', 'info', 'warning', 'meta'];

/**
 * The worst contrast a signal WORD reaches: the page, the panel, and the
 * signal's own tinted chip (see `SIGNAL_TINT_STEPS`).
 *
 * A chip's ground is the signal itself at 5-25% over the surface, so it is
 * always closer to the word than the paper is. Solving for the paper alone is
 * what left `one-dark-pro-soft`'s error at 3.87:1 inside its own 10% badge.
 */
export function signalWorstContrast(color: string, palette: ThemePalette, slot: SignalSlot): number {
  let worst = worstTextContrast(color, palette);
  for (const surface of [palette.paper, palette.canvas]) {
    for (const step of SIGNAL_TINT_STEPS) {
      const chip = mixHex(surface, palette[slot], step / 100);
      const contrast = contrastBetween(color, chip);
      if (contrast < worst) worst = contrast;
    }
  }
  return Number.isFinite(worst) ? worst : 0;
}

/** A signal colour mixed toward the extreme until it reads as TEXT anywhere it
 *  lands: paper, canvas, or its own tinted chip. The fill itself (`bg-error`)
 *  keeps the palette colour. */
export function signalTextColor(palette: ThemePalette, slot: SignalSlot): string {
  const base = palette[slot];
  if (!parseHexColor(base)) return base;
  if (signalWorstContrast(base, palette, slot) >= MUTED_CONTRAST_FLOOR) return base;

  // Toward BLACK on a light palette and WHITE on a dark one: the signal keeps
  // its hue and moves away from its surface, which is what "make this readable
  // without changing what it means" looks like.
  const extreme = palette.variant === 'dark' ? '#ffffff' : '#000000';
  for (let ratio = MIX_STEP; ratio <= 1; ratio += MIX_STEP) {
    const mixed = mixHex(base, extreme, ratio);
    if (signalWorstContrast(mixed, palette, slot) >= MUTED_CONTRAST_FLOOR) return mixed;
  }
  return extreme;
}

/**
 * The colour to put ON a solid signal fill (`bg-error text-error-on`).
 *
 * `text-canvas` was the pair: it only works while the fill is on the far side of
 * the canvas from it. Measured, `bg-error text-canvas` failed on 12 of 32 light
 * palettes (2.85:1 on `mono-light`) and 8 of 31 dark ones (3.40:1 on
 * `fields-of-the-shire-dark`). This picks the palette surface with the most
 * contrast, falling back to pure white or black when both surfaces lose.
 */
export function onSignalTextColor(palette: ThemePalette, slot: SignalSlot): string {
  const fill = palette[slot];
  let best = palette.paper;
  let bestContrast = 0;
  for (const candidate of [palette.paper, palette.canvas, '#ffffff', '#000000']) {
    const contrast = contrastBetween(candidate, fill);
    if (contrast > bestContrast) {
      best = candidate;
      bestContrast = contrast;
    }
  }
  return best;
}
