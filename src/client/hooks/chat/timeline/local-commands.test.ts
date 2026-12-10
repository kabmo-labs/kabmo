/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The Kabmo-owned UI commands: `/tree`, `/copy`, `/open` answer locally and
 * publish the signal the timeline listens for. A name that is not one of them
 * must fall through to omp (or its guard), never be swallowed here.
 */

import { describe, expect, test } from 'bun:test';
import { dispatchLocalCommand } from './local-commands';
import { subscribeClientSignal } from '@/client/lib/signals';

function capture(): { events: string[]; stop: () => void } {
  const events: string[] = [];
  const unsubscribe = [
    subscribeClientSignal('session-tree-open', () => events.push('tree')),
    subscribeClientSignal('copy-picker-open', () => events.push('copy')),
    subscribeClientSignal('open-last-link', () => events.push('open')),
  ];
  return { events, stop: () => unsubscribe.forEach((off) => off()) };
}

describe('dispatchLocalCommand UI verbs', () => {
  test('tree, copy and open publish their surface once', () => {
    const { events, stop } = capture();
    try {
      expect(dispatchLocalCommand('/tree', [], 's1')).toBe(true);
      expect(dispatchLocalCommand('/copy', [], 's1')).toBe(true);
      expect(dispatchLocalCommand('/open', [], 's1')).toBe(true);
      expect(events).toEqual(['tree', 'copy', 'open']);
    } finally {
      stop();
    }
  });

  test('the command token is case-insensitive and ignores leading space', () => {
    const { events, stop } = capture();
    try {
      expect(dispatchLocalCommand('   /TREE', [], 's1')).toBe(true);
      expect(events).toEqual(['tree']);
    } finally {
      stop();
    }
  });

  test('no session means no local surface, so the caller keeps its normal path', () => {
    const { events, stop } = capture();
    try {
      expect(dispatchLocalCommand('/tree', [], null)).toBe(false);
      expect(events).toEqual([]);
    } finally {
      stop();
    }
  });

  test('an unknown slash command is not answered here', () => {
    const { events, stop } = capture();
    try {
      expect(dispatchLocalCommand('/usage', [], 's1')).toBe(false);
      expect(events).toEqual([]);
    } finally {
      stop();
    }
  });
});