/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which ACP mode ladders are access policies.
 *
 * The fixture ladders are the ones measured on this machine (or read from the
 * adapter's own table) — the composer used to draw them as "Session Mode"
 * beside Kabmo's Access Control, so "Bypass permissions" and "Always ask" were
 * on screen at once. opencode, cursor and `omp-acp` must keep their own
 * session-mode control; their ladders are workflow agents, not permissions.
 */

import { describe, expect, test } from 'bun:test';
import { accessLadder } from '@/client/hooks/chat/timeline/access-ladder';
import type { SessionModeState } from '@kabmo-labs/kabmo-harness/session-modes';

function ladder(current: string, values: Array<[string, string]>): SessionModeState {
  return { currentValue: current, values: values.map(([value, name]) => ({ value, name })) };
}

describe('accessLadder', () => {
  test('claude’s permission modes are the access control', () => {
    const mode = ladder('default', [
      ['default', 'Manual'],
      ['acceptEdits', 'Accept edits'],
      ['plan', 'Plan'],
      ['auto', 'Auto'],
      ['bypassPermissions', 'Bypass permissions'],
    ]);
    expect(accessLadder(mode)).toBe(mode);
  });

  test('measured permission ladders from the other ACP adapters are too', () => {
    // codex sandbox modes, zcode's guarded/yolo pair, antigravity's defaults,
    // command-code's five, qwen's cycle, kimi's, hermes' edit policy.
    for (const mode of [
      ladder('agent', [['read-only', 'Read-only'], ['workspace-write', 'Workspace access'], ['agent', 'Auto review'], ['agent-full-access', 'Full access']]),
      ladder('yolo', [['plan', 'plan'], ['build', 'build'], ['edit', 'edit'], ['guarded', 'guarded'], ['yolo', 'yolo']]),
      ladder('default', [['default', 'Default'], ['accept-edits', 'Accept edits'], ['auto', 'Auto'], ['plan', 'Plan']]),
      ladder('default', [['default', 'Default'], ['auto-accept', 'Auto accept'], ['plan', 'Plan'], ['dont-ask', 'Don’t ask'], ['bypass', 'Bypass']]),
      ladder('default', [['plan', 'Plan'], ['default', 'Ask permissions'], ['auto-edit', 'Auto-edit'], ['auto', 'Auto'], ['yolo', 'YOLO']]),
      ladder('default', [['default', 'Default'], ['plan', 'Plan'], ['auto', 'Auto'], ['yolo', 'YOLO']]),
      ladder('default', [['default', 'Default'], ['accept_edits', 'Accept Edits'], ['dont_ask', 'Don’t Ask']]),
    ]) {
      expect(accessLadder(mode)).toBe(mode);
    }
  });

  test('workflow ladders keep their own session-mode control', () => {
    // omp-acp's default/plan pair: Plan is already its own toggle.
    expect(accessLadder(ladder('default', [['default', 'Default'], ['plan', 'Plan']]))).toBeNull();
    // opencode's agent roster.
    expect(accessLadder(ladder('build', [['build', 'Build'], ['plan', 'Plan'], ['Sisyphus - ultraworker', 'Sisyphus - ultraworker'], ['architect', 'architect']]))).toBeNull();
    // cursor's interaction modes.
    expect(accessLadder(ladder('agent', [['agent', 'Agent'], ['ask', 'Ask'], ['plan', 'Plan']]))).toBeNull();
  });

  test('no ladder or a single value is not a control', () => {
    expect(accessLadder(null)).toBeNull();
    expect(accessLadder(undefined)).toBeNull();
    expect(accessLadder(ladder('yolo', [['yolo', 'YOLO']]))).toBeNull();
  });
});
