/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's mode glyphs, pinned against the ladders each harness actually
 * publishes (probe `modeValues` for installed adapters, the measured fixture
 * table in `access-ladder.test.ts` for the rest).
 *
 * The narrow composer shows the glyph ALONE, so a wrong classification is not
 * cosmetic: it claims an access level the agent is not in. The table also pins
 * the two precedence rules that are easy to get wrong — `dont-ask` must reach
 * bypass before `ask`, and `auto-accept` must reach auto before `accept`.
 */

import { describe, expect, test } from 'bun:test';
import {
  composerModeIconKind,
  type ComposerModeIconKind,
} from '@/client/components/workspace/chat-timeline/chat-input/mode-icons';

const ACCESS_ROWS: Array<[string, string, ComposerModeIconKind]> = [
  ['claude', 'default|Manual', 'ask'],
  ['claude', 'acceptEdits|Accept edits', 'edit'],
  ['claude', 'plan|Plan', 'plan'],
  ['claude', 'auto|Auto', 'auto'],
  ['claude', 'bypassPermissions|Bypass permissions', 'bypass'],

  ['codex', 'read-only|Read-only', 'ask'],
  ['codex', 'workspace-write|Workspace access', 'edit'],
  ['codex', 'agent|Auto review', 'auto'],
  ['codex', 'agent-full-access|Full access', 'bypass'],

  ['zcode', 'plan|plan', 'plan'],
  ['zcode', 'build|build', 'build'],
  ['zcode', 'edit|edit', 'edit'],
  ['zcode', 'guarded|guarded', 'auto'],
  ['zcode', 'yolo|yolo', 'bypass'],

  ['antigravity', 'default|Default', 'ask'],
  ['antigravity', 'accept-edits|Accept edits', 'edit'],
  ['antigravity', 'auto|Auto', 'auto'],
  ['antigravity', 'plan|Plan', 'plan'],

  ['command-code', 'default|Default', 'ask'],
  ['command-code', 'auto-accept|Auto accept', 'auto'],
  ['command-code', 'plan|Plan', 'plan'],
  ['command-code', 'dont-ask|Don’t ask', 'bypass'],
  ['command-code', 'bypass|Bypass', 'bypass'],

  ['qwen', 'plan|Plan', 'plan'],
  ['qwen', 'default|Ask permissions', 'ask'],
  ['qwen', 'auto-edit|Auto-edit', 'edit'],
  ['qwen', 'auto|Auto', 'auto'],
  ['qwen', 'yolo|YOLO', 'bypass'],

  ['kimi', 'default|Default', 'ask'],
  ['kimi', 'plan|Plan', 'plan'],
  ['kimi', 'auto|Auto', 'auto'],
  ['kimi', 'yolo|YOLO', 'bypass'],

  ['hermes', 'default|Default', 'ask'],
  ['hermes', 'accept_edits|Accept Edits', 'edit'],
  ['hermes', 'dont_ask|Don’t Ask', 'bypass'],

  ['omp-rpc', 'always-ask|Always ask', 'ask'],
  ['omp-rpc', 'write|Minimal', 'edit'],
  ['omp-rpc', 'yolo|Full bypass', 'bypass'],
];

describe('composerModeIconKind: access ladders', () => {
  for (const [harness, row, expected] of ACCESS_ROWS) {
    const [value, name] = row.split('|');
    test(`${harness}: ${name} → ${expected}`, () => {
      expect(composerModeIconKind({ value, name })).toBe(expected);
    });
  }

  test('a value without a label still classifies', () => {
    expect(composerModeIconKind({ value: 'bypassPermissions' })).toBe('bypass');
    expect(composerModeIconKind({ value: 'workspace-write' })).toBe('edit');
    expect(composerModeIconKind({ value: 'dont-ask' })).toBe('bypass');
  });

  test('an unknown access label falls back to the ask glyph', () => {
    expect(composerModeIconKind({ value: 'custom-safe', name: 'Custom safe' })).toBe('ask');
  });
});

describe('composerModeIconKind: session-mode ladders', () => {
  test('plan and build keep their own glyphs on a workflow ladder', () => {
    expect(composerModeIconKind({ value: 'plan', name: 'Plan' }, 'session')).toBe('plan');
    expect(composerModeIconKind({ value: 'build', name: 'Build' }, 'session')).toBe('build');
  });

  test('every other workflow value stays a layers row', () => {
    for (const choice of [
      { value: 'default', name: 'Default' },
      { value: 'agent', name: 'Agent' },
      { value: 'ask', name: 'Ask' },
      { value: 'architect', name: 'architect' },
      { value: 'Sisyphus - ultraworker', name: 'Sisyphus - ultraworker' },
    ]) {
      expect(composerModeIconKind(choice, 'session')).toBe('workflow');
    }
  });
});
