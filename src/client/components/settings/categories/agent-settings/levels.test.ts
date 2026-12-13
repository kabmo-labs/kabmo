/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';

import { AGENT_THINKING_LEVELS } from './levels';

describe('AGENT_THINKING_LEVELS', () => {
  test("mirrors omp 19.6.0's CLI selectors, persistent included", () => {
    // A level omp accepts but this list omits is unreachable from the agent
    // pane; one it rejects is written and silently ignored on spawn.
    expect([...AGENT_THINKING_LEVELS]).toEqual([
      'off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'persistent', 'auto',
    ]);
  });
});
