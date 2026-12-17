/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The header's TITLE policy under a tab strip.
 *
 * A tab-style column drew two rows naming the same view — the chip, then the
 * view's own `PanelHeader`. Deleting the whole row took real controls with it:
 * `Usage`'s generation timestamp, `Todos`' refresh button and progress line,
 * and `Plan`'s file count and refresh button. So the strip suppresses only the
 * TITLE (`PanelHeading`), and every view keeps its header row and its facts.
 */

import { describe, expect, test } from 'bun:test';
import {
  PanelHeading,
  showsPanelTitle,
} from '@/client/components/workspace/panel-header/title-policy';

describe('showsPanelTitle', () => {
  test('the rail always states the view name', () => {
    expect(showsPanelTitle(false)).toBe(true);
  });

  test('the strip never repeats what its chip already says', () => {
    expect(showsPanelTitle(true)).toBe(false);
  });
});

describe('PanelHeading', () => {
  test('renders the title under the rail', () => {
    expect(PanelHeading({ tabsMode: false, children: 'Todos' })).not.toBeNull();
  });

  test('renders nothing under the strip, leaving the header row to its controls', () => {
    expect(PanelHeading({ tabsMode: true, children: 'Todos' })).toBeNull();
  });
});
