/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  MAX_TERMINAL_QUICK_COMMAND_LABEL,
  MAX_TERMINAL_QUICK_COMMAND_LENGTH,
  MAX_TERMINAL_QUICK_COMMANDS,
  TERMINAL_QUICK_PRESETS,
  addQuickCommand,
  newQuickCommandId,
  quickCommandLabel,
  readQuickCommands,
  removeQuickCommand,
  updateQuickCommand,
  validateQuickCommandDraft,
  type TerminalQuickCommand,
} from '@/shared/lib/workspace/terminal/quick-commands';

const base: TerminalQuickCommand[] = [
  { id: 'qc-1', label: 'deploy', command: 'bun run build && bun run deploy' },
  { id: 'qc-2', label: '', command: 'tail -f logs/app.log' },
];

describe('terminal quick commands model', () => {
  test('presets keep the built-in shell shortcuts', () => {
    expect(TERMINAL_QUICK_PRESETS.map((preset) => preset.label)).toEqual([
      'bun build',
      'bun test',
      'git status',
      'git diff',
      'ls -la',
      'pwd',
      'bun -v',
    ]);
  });

  test('label falls back to the command when empty', () => {
    expect(quickCommandLabel(base[0])).toBe('deploy');
    expect(quickCommandLabel(base[1])).toBe('tail -f logs/app.log');
  });

  test('validation trims and rejects empty, multiline and oversized drafts', () => {
    expect(validateQuickCommandDraft({ label: '  deploy ', command: ' bun test ' })).toEqual({
      ok: true,
      value: { label: 'deploy', command: 'bun test' },
    });
    expect(validateQuickCommandDraft({ label: 'x', command: '   ' })).toEqual({
      ok: false,
      error: 'Command is required.',
    });
    expect(validateQuickCommandDraft({ label: 'x', command: 'echo a\necho b' })).toEqual({
      ok: false,
      error: 'Command must be a single line.',
    });
    expect(
      validateQuickCommandDraft({
        label: 'x',
        command: 'a'.repeat(MAX_TERMINAL_QUICK_COMMAND_LENGTH + 1),
      }),
    ).toEqual({
      ok: false,
      error: `Command is limited to ${MAX_TERMINAL_QUICK_COMMAND_LENGTH} characters.`,
    });
    expect(
      validateQuickCommandDraft({
        label: 'a'.repeat(MAX_TERMINAL_QUICK_COMMAND_LABEL + 1),
        command: 'pwd',
      }),
    ).toEqual({
      ok: false,
      error: `Label is limited to ${MAX_TERMINAL_QUICK_COMMAND_LABEL} characters.`,
    });
  });

  test('read drops malformed rows instead of rendering them', () => {
    const stored = [
      { id: 'qc-1', label: ' deploy ', command: ' bun test ' },
      { id: 'qc-1', label: 'duplicate id', command: 'pwd' },
      { id: 'qc-2', label: 'multi', command: 'echo a\necho b' },
      { id: 'qc-3', label: 'too long', command: 'a'.repeat(MAX_TERMINAL_QUICK_COMMAND_LENGTH + 1) },
      { id: '', label: 'no id', command: 'pwd' },
      { id: 'qc-4', command: '   ' },
      null,
      'not an object',
    ];
    expect(readQuickCommands(stored)).toEqual([
      { id: 'qc-1', label: 'deploy', command: 'bun test' },
    ]);
    expect(readQuickCommands(undefined)).toEqual([]);
    expect(readQuickCommands({ nope: true })).toEqual([]);
  });

  test('read caps the list at the stored maximum', () => {
    const stored = Array.from({ length: MAX_TERMINAL_QUICK_COMMANDS + 5 }, (_, index) => ({
      id: `qc-${index}`,
      label: `cmd ${index}`,
      command: `echo ${index}`,
    }));
    expect(readQuickCommands(stored)).toHaveLength(MAX_TERMINAL_QUICK_COMMANDS);
  });

  test('add appends a trimmed command and rejects duplicates or overflow', () => {
    const added = addQuickCommand(base, { label: ' test ', command: ' bun test ' }, 'qc-3');
    expect(added).toEqual({
      ok: true,
      commands: [
        ...base,
        { id: 'qc-3', label: 'test', command: 'bun test' },
      ],
    });

    expect(addQuickCommand(base, { label: 'x', command: 'pwd' }, 'qc-1')).toEqual({
      ok: false,
      error: 'Could not create a unique command id. Try again.',
    });

    const full = Array.from({ length: MAX_TERMINAL_QUICK_COMMANDS }, (_, index) => ({
      id: `qc-${index}`,
      label: '',
      command: `echo ${index}`,
    }));
    expect(addQuickCommand(full, { label: '', command: 'pwd' }, 'qc-new')).toEqual({
      ok: false,
      error: `You can keep up to ${MAX_TERMINAL_QUICK_COMMANDS} custom commands.`,
    });
  });

  test('update edits one command in place and refuses a missing id', () => {
    expect(updateQuickCommand(base, 'qc-2', { label: 'logs', command: 'tail -f app.log' })).toEqual({
      ok: true,
      commands: [
        base[0],
        { id: 'qc-2', label: 'logs', command: 'tail -f app.log' },
      ],
    });
    expect(updateQuickCommand(base, 'missing', { label: 'x', command: 'pwd' })).toEqual({
      ok: false,
      error: 'That command no longer exists.',
    });
  });

  test('remove drops only the matching id', () => {
    expect(removeQuickCommand(base, 'qc-1')).toEqual([base[1]]);
    expect(removeQuickCommand(base, 'missing')).toEqual(base);
  });

  test('generated ids are unique and prefixed', () => {
    const first = newQuickCommandId();
    const second = newQuickCommandId();
    expect(first.startsWith('qc-')).toBe(true);
    expect(first).not.toBe(second);
  });
});
