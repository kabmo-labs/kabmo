/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Quick commands for the terminal panel.
 *
 * The presets are code and never stored. The user's own commands live in the
 * global `kabmo_settings` blob under `terminalQuickCommands`, so they follow
 * the user across workspaces, sessions and reloads. A stored entry is
 * `{ id, label, command }`: labels and commands are trimmed on write, and
 * malformed rows are dropped on read rather than rendered as a chip that types
 * garbage into a shell.
 */

export const TERMINAL_QUICK_COMMANDS_SETTING_KEY = 'terminalQuickCommands';
export const MAX_TERMINAL_QUICK_COMMAND_LABEL = 60;
export const MAX_TERMINAL_QUICK_COMMAND_LENGTH = 1000;
export const MAX_TERMINAL_QUICK_COMMANDS = 50;
/** Custom chips drawn in the strip before the overflow chip takes over. */
export const MAX_VISIBLE_TERMINAL_QUICK_COMMANDS = 8;

export interface TerminalQuickPreset {
  label: string;
  command: string;
}

export interface TerminalQuickCommand {
  id: string;
  label: string;
  command: string;
}

export interface TerminalQuickCommandDraft {
  label: string;
  command: string;
}

export const TERMINAL_QUICK_PRESETS: readonly TerminalQuickPreset[] = [
  { label: 'bun build', command: 'bun run build' },
  { label: 'bun test', command: 'bun test' },
  { label: 'git status', command: 'git status -s' },
  { label: 'git diff', command: 'git diff' },
  { label: 'ls -la', command: 'ls -la' },
  { label: 'pwd', command: 'pwd' },
  { label: 'bun -v', command: 'bun --version' },
];

export type QuickCommandWrite =
  | { ok: true; commands: TerminalQuickCommand[] }
  | { ok: false; error: string };

/** What a chip and a modal row show; an empty label falls back to the command. */
export function quickCommandLabel(entry: { label: string; command: string }): string {
  return entry.label.trim() || entry.command.trim();
}

export function validateQuickCommandDraft(
  draft: TerminalQuickCommandDraft,
): { ok: true; value: TerminalQuickCommandDraft } | { ok: false; error: string } {
  const command = draft.command.trim();
  const label = draft.label.trim();
  if (!command) return { ok: false, error: 'Command is required.' };
  if (/[\r\n]/.test(command)) return { ok: false, error: 'Command must be a single line.' };
  if (command.length > MAX_TERMINAL_QUICK_COMMAND_LENGTH) {
    return { ok: false, error: `Command is limited to ${MAX_TERMINAL_QUICK_COMMAND_LENGTH} characters.` };
  }
  if (label.length > MAX_TERMINAL_QUICK_COMMAND_LABEL) {
    return { ok: false, error: `Label is limited to ${MAX_TERMINAL_QUICK_COMMAND_LABEL} characters.` };
  }
  return { ok: true, value: { label, command } };
}

/** Read the stored array; malformed rows are dropped, never repaired. */
export function readQuickCommands(value: unknown): TerminalQuickCommand[] {
  if (!Array.isArray(value)) return [];
  const out: TerminalQuickCommand[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.trim() : '';
    const command = typeof record.command === 'string' ? record.command.trim() : '';
    if (!id || !command || seen.has(id)) continue;
    if (command.length > MAX_TERMINAL_QUICK_COMMAND_LENGTH) continue;
    if (/[\r\n]/.test(command)) continue;
    const rawLabel = typeof record.label === 'string' ? record.label.trim() : '';
    seen.add(id);
    out.push({
      id,
      label: rawLabel.slice(0, MAX_TERMINAL_QUICK_COMMAND_LABEL),
      command,
    });
    if (out.length >= MAX_TERMINAL_QUICK_COMMANDS) break;
  }
  return out;
}

export function addQuickCommand(
  commands: readonly TerminalQuickCommand[],
  draft: TerminalQuickCommandDraft,
  id: string,
): QuickCommandWrite {
  const checked = validateQuickCommandDraft(draft);
  if (!checked.ok) return checked;
  if (commands.length >= MAX_TERMINAL_QUICK_COMMANDS) {
    return { ok: false, error: `You can keep up to ${MAX_TERMINAL_QUICK_COMMANDS} custom commands.` };
  }
  const cleanId = id.trim();
  if (!cleanId || commands.some((entry) => entry.id === cleanId)) {
    return { ok: false, error: 'Could not create a unique command id. Try again.' };
  }
  return { ok: true, commands: [...commands, { id: cleanId, ...checked.value }] };
}

export function updateQuickCommand(
  commands: readonly TerminalQuickCommand[],
  id: string,
  draft: TerminalQuickCommandDraft,
): QuickCommandWrite {
  const checked = validateQuickCommandDraft(draft);
  if (!checked.ok) return checked;
  if (!commands.some((entry) => entry.id === id)) {
    return { ok: false, error: 'That command no longer exists.' };
  }
  return {
    ok: true,
    commands: commands.map((entry) => (entry.id === id ? { id, ...checked.value } : entry)),
  };
}

export function removeQuickCommand(
  commands: readonly TerminalQuickCommand[],
  id: string,
): TerminalQuickCommand[] {
  return commands.filter((entry) => entry.id !== id);
}

/** Client-side id for a stored command; it only keys the row and its edits. */
export function newQuickCommandId(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  const random = cryptoApi && typeof cryptoApi.randomUUID === 'function'
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `qc-${random}`;
}
