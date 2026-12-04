/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The border style's contract.
 *
 * The rule that matters is the FALLBACK and the ABSENT state: a stored value
 * this build cannot draw must resolve to `borderless` (the shipped default),
 * while `hairline` is exactly the state CSS paints with no attribute.
 */

import { describe, expect, test } from 'bun:test';
import {
  BORDER_ATTRIBUTE,
  BORDER_STYLES,
  BORDER_STYLE_COPY,
  BORDER_STYLE_SETTING_KEY,
  BORDER_STYLE_WITHOUT_ATTRIBUTE,
  DEFAULT_BORDER_STYLE,
  isBorderStyle,
  resolveBorderStyle,
} from '@/shared/lib/theme/border-style';

describe('isBorderStyle', () => {
  test('accepts exactly the two styles', () => {
    expect(BORDER_STYLES.map(isBorderStyle)).toEqual([true, true]);
  });

  test('refuses what another build or a corrupted blob could carry', () => {
    for (const value of ['', 'Borderless', 'none', '0', 0, 1, true, null, undefined, {}, ['borderless']]) {
      expect(isBorderStyle(value)).toBe(false);
    }
  });
});

describe('resolveBorderStyle', () => {
  test('keeps a style this build draws', () => {
    expect(resolveBorderStyle('hairline')).toBe('hairline');
    expect(resolveBorderStyle('borderless')).toBe('borderless');
  });

  test('an unknown value lands on borderless, never on a rule set that does not exist', () => {
    expect(resolveBorderStyle('naked')).toBe(DEFAULT_BORDER_STYLE);
    expect(resolveBorderStyle(undefined)).toBe(DEFAULT_BORDER_STYLE);
    expect(resolveBorderStyle(null)).toBe(DEFAULT_BORDER_STYLE);
  });

  test('a fresh install ships borderless, while the absent attribute stays hairline', () => {
    // The shipped default is the look a fresh install gets; the ABSENT state is
    // what CSS paints with no attribute. They diverge on purpose, so a writer
    // that compared against the default would clear `borderless` and paint
    // rules.
    expect(DEFAULT_BORDER_STYLE).toBe('borderless');
    expect(BORDER_STYLE_WITHOUT_ATTRIBUTE).toBe('hairline');
  });
});

describe('the style table', () => {
  test('the attribute and the settings key are the names the writers use', () => {
    expect(BORDER_ATTRIBUTE).toBe('data-borders');
    expect(BORDER_STYLE_SETTING_KEY).toBe('borderStyle');
  });

  test('every style carries its own label, caption and description', () => {
    const labels = BORDER_STYLES.map((style) => BORDER_STYLE_COPY[style].label);
    expect(new Set(labels).size).toBe(BORDER_STYLES.length);
    for (const style of BORDER_STYLES) {
      expect(BORDER_STYLE_COPY[style].description.length).toBeGreaterThan(0);
      expect(BORDER_STYLE_COPY[style].caption.length).toBeGreaterThan(0);
    }
  });

  test('the borderless copy promises exactly what the CSS removes', () => {
    // The description is the contract a user reads: it says the separators go
    // and badges and controls keep their edges. If the CSS ever stops honouring
    // that split, this sentence is the thing that becomes a lie.
    expect(BORDER_STYLE_COPY.borderless.description).toContain('Badges, fields and switches keep their edge');
  });
});
