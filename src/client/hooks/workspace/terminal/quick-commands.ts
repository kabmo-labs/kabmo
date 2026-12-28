/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useState } from 'preact/hooks';
import { readKabmoSetting, writeKabmoSettings } from '@/shared/lib/settings/client';
import {
  TERMINAL_QUICK_COMMANDS_SETTING_KEY,
  addQuickCommand,
  newQuickCommandId,
  readQuickCommands,
  removeQuickCommand,
  updateQuickCommand,
  type QuickCommandWrite,
  type TerminalQuickCommand,
  type TerminalQuickCommandDraft,
} from '@/shared/lib/workspace/terminal/quick-commands';

export interface TerminalQuickCommandsStore {
  commands: TerminalQuickCommand[];
  add: (draft: TerminalQuickCommandDraft) => QuickCommandWrite;
  update: (id: string, draft: TerminalQuickCommandDraft) => QuickCommandWrite;
  remove: (id: string) => void;
}

/**
 * The global custom quick commands, persisted in the `kabmo_settings` blob.
 * The snapshot is primed at boot, so the strip has the stored commands on its
 * first render. Every mutation writes the whole array back; the server merges
 * the blob key, and arrays replace.
 */
export function useTerminalQuickCommands(): TerminalQuickCommandsStore {
  const [commands, setCommands] = useState<TerminalQuickCommand[]>(() =>
    readQuickCommands(readKabmoSetting<unknown>(TERMINAL_QUICK_COMMANDS_SETTING_KEY)),
  );

  const persist = useCallback((next: TerminalQuickCommand[]) => {
    setCommands(next);
    writeKabmoSettings({ [TERMINAL_QUICK_COMMANDS_SETTING_KEY]: next });
  }, []);

  const add = useCallback((draft: TerminalQuickCommandDraft): QuickCommandWrite => {
    const result = addQuickCommand(commands, draft, newQuickCommandId());
    if (result.ok) persist(result.commands);
    return result;
  }, [commands, persist]);

  const update = useCallback((id: string, draft: TerminalQuickCommandDraft): QuickCommandWrite => {
    const result = updateQuickCommand(commands, id, draft);
    if (result.ok) persist(result.commands);
    return result;
  }, [commands, persist]);

  const remove = useCallback((id: string) => {
    const next = removeQuickCommand(commands, id);
    if (next.length !== commands.length) persist(next);
  }, [commands, persist]);

  return { commands, add, update, remove };
}
