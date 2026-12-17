/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Session-owned terminal tabs.
 *
 * The persisted list is `terminal.tabs`; `terminal.id` stays the ACTIVE tab's
 * terminal id so the existing single-terminal hook reconnects unchanged when the
 * selection changes. A session written before tabs migrates its `terminal.id`
 * into a one-tab list on first load.
 */
import { useCallback, useEffect } from 'preact/hooks';
import { useSessionState, useSharedSessionState } from '@/client/hooks/workspace/session-state';
import { useSessionStateContext } from '@/client/hooks/workspace/session-state/context';
import { getSessionValue } from '@/shared/lib/workspace/session-state/store';
import { newTerminalId } from '@/shared/lib/workspace/terminal/protocol';

export interface TerminalTab {
  id: string;
  name: string;
}

export interface TerminalTabsState {
  tabs: TerminalTab[];
  activeId: string;
  addTab: () => string;
  selectTab: (id: string) => void;
  closeTab: (id: string) => void;
  renameTab: (id: string, name: string) => void;
  adoptTab: (id: string, shell: string) => void;
}

export function useTerminalTabs(options: { visible: boolean }): TerminalTabsState {
  const { sessionId, ready } = useSessionStateContext();
  const [tabs, setTabs] = useSessionState<TerminalTab[]>('terminal.tabs', []);
  const [activeId, setActiveId] = useSessionState<string>('terminal.activeId', '');
  const [terminalId, setTerminalId] = useSharedSessionState<string>('terminal.id', '');
  const [opened, setOpened] = useSharedSessionState<boolean>('terminal.opened', false);

  // Migrate legacy single-id state and create the first tab on first open.
  useEffect(() => {
    if (!ready) return;
    const stored = getSessionValue<TerminalTab[]>(sessionId, 'terminal.tabs');
    if (!Array.isArray(stored)) {
      if (terminalId) {
        setTabs([{ id: terminalId, name: '' }]);
        setActiveId(terminalId);
        return;
      }
      if (options.visible || opened) {
        const id = newTerminalId();
        setTabs([{ id, name: '' }]);
        setActiveId(id);
        setTerminalId(id);
        setOpened(true);
      }
      return;
    }
    if (stored.length === 0) {
      if (terminalId) setTerminalId('');
      if (activeId) setActiveId('');
      return;
    }
    if (activeId && activeId !== terminalId && stored.some((tab) => tab.id === activeId)) {
      setTerminalId(activeId);
      return;
    }
    if (terminalId && !stored.some((tab) => tab.id === terminalId)) {
      const index = stored.findIndex((tab) => tab.id === activeId);
      if (index >= 0) {
        const next = stored.map((tab, i) => (i === index ? { ...tab, id: terminalId } : tab));
        setTabs(next);
        setActiveId(terminalId);
      } else {
        setTabs([...stored, { id: terminalId, name: '' }]);
        setActiveId(terminalId);
      }
      return;
    }
    if (!activeId && terminalId) setActiveId(terminalId);
    if (!terminalId && activeId) setTerminalId(activeId);
  }, [ready, sessionId, tabs, activeId, terminalId, opened, options.visible, setActiveId, setTabs, setTerminalId, setOpened]);

  const addTab = useCallback(() => {
    const id = newTerminalId();
    const stored = getSessionValue<TerminalTab[]>(sessionId, 'terminal.tabs') ?? [];
    setTabs([...stored, { id, name: '' }]);
    setActiveId(id);
    setTerminalId(id);
    setOpened(true);
    return id;
  }, [sessionId, setActiveId, setOpened, setTabs, setTerminalId]);

  const selectTab = useCallback((id: string) => {
    setActiveId(id);
    setTerminalId(id);
    setOpened(true);
  }, [setActiveId, setOpened, setTerminalId]);

  const closeTab = useCallback((id: string) => {
    void fetch(`/api/terminal/sessions?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    const stored = getSessionValue<TerminalTab[]>(sessionId, 'terminal.tabs') ?? [];
    const remaining = stored.filter((tab) => tab.id !== id);
    setTabs(remaining);
    if (id !== activeId) return;
    if (remaining.length > 0) {
      const next = remaining[remaining.length - 1] as TerminalTab;
      setActiveId(next.id);
      setTerminalId(next.id);
      return;
    }
    setActiveId('');
    setTerminalId('');
    setOpened(false);
  }, [activeId, sessionId, setActiveId, setOpened, setTabs, setTerminalId]);

  const renameTab = useCallback((id: string, name: string) => {
    const stored = getSessionValue<TerminalTab[]>(sessionId, 'terminal.tabs') ?? [];
    setTabs(stored.map((tab) => (tab.id === id ? { ...tab, name: name.trim().slice(0, 60) } : tab)));
  }, [sessionId, setTabs]);

  const adoptTab = useCallback((id: string, shell: string) => {
    const stored = getSessionValue<TerminalTab[]>(sessionId, 'terminal.tabs') ?? [];
    if (!stored.some((tab) => tab.id === id)) {
      setTabs([...stored, { id, name: shell.split('/').pop() ?? '' }]);
    }
    setActiveId(id);
    setTerminalId(id);
    setOpened(true);
  }, [sessionId, setActiveId, setOpened, setTabs, setTerminalId]);

  return { tabs, activeId, addTab, selectTab, closeTab, renameTab, adoptTab };
}
