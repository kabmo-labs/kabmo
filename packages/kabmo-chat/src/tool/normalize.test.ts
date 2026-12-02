/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { normalizeToolCall } from './normalize';

describe('normalizeToolCall', () => {
  test('reclassifies a stored `custom` verdict from an older build', () => {
    const call = normalizeToolCall({
      id: 'c1',
      name: 'update_steps',
      type: 'custom',
      input: { steps: [{ title: 'One', status: 'done' }] },
      render: { key: 'custom', normalized: false },
    } as never);
    expect(call.render).toEqual({ key: 'todo', normalized: true });
  });

  test('keeps a family this build already classified', () => {
    const stored = { key: 'todo', normalized: true } as const;
    const call = normalizeToolCall({
      id: 'c2',
      name: 'todowrite',
      type: 'custom',
      render: stored,
    } as never);
    expect(call.render).toBe(stored);
  });

  test('a call that still has no family is left untouched', () => {
    const input = {
      id: 'c3',
      name: 'VendorWidget',
      type: 'custom',
      render: { key: 'custom', normalized: false },
    } as never;
    expect(normalizeToolCall(input)).toBe(input);
  });
});
