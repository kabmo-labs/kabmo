/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The ink WEIGHT rules of the generated paint stylesheet.
 *
 * Split from `icon-paint-css.test.ts` to stay under the file-size ceiling; the
 * baseline rules are pinned there, the mode/authority ones here. A weight is a
 * mute (`text-ink/60`): it must match one class TOKEN, scale chroma only, stay
 * gated on the colour mode, and never touch the project accent — each of those
 * failed once, and each fails silently (measured: the composer's target picker
 * painted its folder at the HOVER weight while resting).
 */

import { describe, expect, test } from 'bun:test';
import { iconPaintStyleSheet } from '@/shared/lib/icons/icon-paint-css';

const css = iconPaintStyleSheet();

describe('the ink weight selectors', () => {
  // Only the rules that read a WEIGHT: the paint rule also sets `--icon-paint`
  // (from `--icon-color`, unconditionally), and it is not a weight.
  const weightRules = css.split('\n').filter((line) => line.includes('--icon-paint:') && line.includes('text-ink'));

  test('a weight matches one class TOKEN, never a substring', () => {
    // `[class*=…]` also fires on the VARIANT token: `text-ink/50
    // group-hover:text-ink/80` matched both `/50` and `/80`, so the resting icon
    // was painted at its HOVER weight — measured on the composer's target
    // picker, `Folder` computed the `/80` paint while the pointer was elsewhere.
    expect(weightRules.length).toBeGreaterThan(0);
    for (const rule of weightRules) {
      expect(rule, rule.slice(0, 90)).toContain('[class~="');
      expect(rule, rule.slice(0, 90)).not.toContain('[class*="text-ink');
    }
  });

  test('a hover weight is stated as a pseudo-class, in the right DOM order', () => {
    // Two independent failures live here. ORDER: `.group` is an ancestor while
    // `[data-icon-style]` sits on `<html>`, so `.group:hover` has to come AFTER
    // the mode gate — written before it, the selector demands a descendant that
    // carries the attribute and never matches (measured: `group-hover` had no
    // effect at all). SPECIFICITY: the variant must outrank the resting rule, so
    // an icon that is muted at rest and bright on hover really does brighten.
    const groupRule = weightRules.find((line) => line.includes('[class~="group-hover:text-ink/80"]')) ?? '';
    expect(groupRule).toMatch(/^\[data-icon-style="color"\] \.group:hover svg\.lucide/);

    const hoverRule = weightRules.find((line) => line.includes('[class~="hover:text-ink/70"]')) ?? '';
    expect(hoverRule).toMatch(/^\[data-icon-style="color"\] svg\.lucide.*\]:hover \{/);

    // The resting rule for the same class must exist too, or the selector is a
    // hover-only paint and the icon changes colour the moment the pointer moves.
    expect(weightRules.some((line) => line.includes('[class~="text-ink/50"]') && !line.includes('hover'))).toBe(true);
  });

  test('the weight scales chroma, and never mixes toward the ink', () => {
    // Mixing toward `var(--theme-ink)` desaturates AND darkens, and darkening is
    // the opposite of a mute: a muted settings icon measured 7.48:1 where the
    // active one read 3.96:1. Multiplying chroma leaves the solved lightness —
    // and therefore the legibility — alone.
    const stepped = weightRules.filter((line) => /text-ink\/\d+"\]/.test(line));
    expect(stepped.length).toBeGreaterThan(0);
    for (const rule of stepped) {
      expect(rule, rule.slice(0, 90)).toContain('oklch(from var(--icon-color) calc(l - ');
      expect(rule, rule.slice(0, 90)).not.toContain('var(--theme-ink)');
      expect(rule, rule.slice(0, 90)).not.toContain('color-mix(');
    }
  });

  test('every weight is gated on the colour mode and skips the project accent', () => {
    for (const rule of weightRules) {
      expect(rule.startsWith('[data-icon-style="color"]'), rule.slice(0, 80)).toBe(true);
      // The project accent is the operator's own mark, never a brand hue.
      expect(rule, rule.slice(0, 80)).toContain(':not(.project-accent-mark)');
    }
  });
});
