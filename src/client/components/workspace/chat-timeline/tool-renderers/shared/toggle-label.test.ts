/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The one wording every style's expand control uses.
 *
 * The subject is bounded HERE, not in the visible text: the row draws the full
 * subject and lets CSS ellipsize it at the row's edge, while the accessible
 * name stays short enough to read. Measured defect this pins: a `bash` subtitle
 * pre-clipped at 80 characters put a literal `…` mid-row, far from the
 * outcome/facts it precedes.
 */

import { describe, expect, test } from 'bun:test';
import { toolToggleLabel } from '@/client/components/workspace/chat-timeline/tool-renderers/shared/toggle-label';

describe('toolToggleLabel', () => {
  test('names the tool and its subject', () => {
    expect(toolToggleLabel('Bash', 'bun test', false)).toBe('Expand Bash — bun test');
    expect(toolToggleLabel('Bash', 'bun test', true)).toBe('Collapse Bash — bun test');
  });

  test('names only the tool when there is no subject', () => {
    expect(toolToggleLabel('Question', undefined, false)).toBe('Expand Question');
    expect(toolToggleLabel('Question', '', false)).toBe('Expand Question');
  });

  test('bounds a long subject in the label, keeping the full one for display', () => {
    const command = `bun test ${'--filter '.repeat(14)}`;
    const label = toolToggleLabel('Bash', command, false);
    expect(label.length).toBe('Expand Bash — '.length + 80);
    expect(label.endsWith('…')).toBe(true);
    expect(command.length).toBeGreaterThan(80);
  });
});
