/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The SSH FS panel: mounts on the left, one working area on the right.
 *
 * Every open tab stays MOUNTED and is hidden with CSS rather than unmounted.
 * That is what keeps an unsaved editor draft and a live shell across a tab
 * switch: unmounting the terminal would close the SSH channel, and unmounting
 * the editor would drop the draft the user has not saved yet.
 *
 * A mount's session is remembered in the browser: the directory it was left in,
 * and when. Selecting a mount visited inside the window reconnects it and lands
 * there, which is what makes a reload continue rather than start over. A mount
 * that drops is retried once, with a toast on either side of the retry.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { usePanelInfo, usePluginId } from '@kabmo-labs/kabmo-ui';
import { Button, InlineError, toast } from '@kabmo-labs/kabmo-ui/components';
import type { ConfigView } from '../protocol';
import { tabTitle } from '../format';
import { BrowserView } from './browser-view';
import { ConfigDrawer } from './config-drawer';
import { ConfigExportDialog } from './config-transfer';
import { EditorViewPanel, type Draft } from './editor-view';
import { McpDialog } from './mcp-dialog';
import { MountsList } from './mounts';
import { RailSplitter } from './rail-splitter';
import { TabStrip } from './tab-strip';
import { TerminalView } from './terminal-view';
import { useMounts } from './use-mounts';
import { useRailWidth } from './use-rail-width';
import { isSessionFresh, readSession, writeSession } from './storage';

interface Tab {
  key: string;
  kind: 'file' | 'terminal';
  mount: string;
  path?: string;
  title: string;
}

export function SshFsPanel() {
  const pluginId = usePluginId() ?? 'sshfs';
  usePanelInfo();
  const mounts = useMounts();
  const rail = useRailWidth();

  const [selected, setSelected] = useState<string | null>(null);
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [paths, setPaths] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [drawer, setDrawer] = useState<{ open: boolean; view: ConfigView | null }>({ open: false, view: null });
  const [notice, setNotice] = useState<string | null>(null);
  const [railHidden, setRailHidden] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const lost = useRef(new Set<string>());

  const current = mounts.configs.find((config) => config.name === selected) ?? null;
  const path = selected ? (paths[selected] ?? '') : '';

  const connect = async (name: string) => {
    const failure = await mounts.connect(name);
    if (failure) setNotice(failure);
  };

  const disconnect = async (name: string) => {
    const failure = await mounts.disconnect(name);
    if (failure) {
      setNotice(failure);
      return;
    }
    // Manual disconnect keeps the remembered DIRECTORY but not the invitation
    // to reconnect: selecting the mount again opens it, and does not silently
    // dial the server.
    writeSession(name, paths[name] ?? '', 0);
  };

  const select = (name: string) => {
    setSelected(name);
    setActive(null);
    setNotice(null);
    const session = readSession(name);
    if (session) setPaths((existing) => ({ ...existing, [name]: session.path }));
    const config = mounts.configs.find((entry) => entry.name === name);
    if (config && !config.connected && isSessionFresh(session, Date.now())) {
      void connect(name);
    }
  };

  // The directory a mount is left in is its session; writing on every
  // navigation is what makes "come back where you left" true after a reload.
  useEffect(() => {
    if (selected) writeSession(selected, path, Date.now());
  }, [selected, path]);

  // A dropped transport is retried for the SELECTED mount only: a background
  // mount nobody is looking at has no reason to hold a socket.
  useEffect(() => {
    const signal = mounts.signal;
    if (!signal || signal.kind !== 'state') return;
    if (signal.connected) {
      if (lost.current.delete(signal.name)) toast(`Reconnected ${signal.name}`, 'success');
      return;
    }
    if (signal.reason !== 'lost') return;
    lost.current.add(signal.name);
    toast(`Connection to ${signal.name} lost — reconnecting…`, 'warning');
    if (signal.name !== selected) return;
    const timer = setTimeout(() => void connect(signal.name), 1200);
    return () => clearTimeout(timer);
  }, [mounts.signal, selected]);

  const openFile = (mount: string, filePath: string) => {
    const key = `${mount}:file:${filePath}`;
    setTabs((existing) =>
      existing.some((tab) => tab.key === key)
        ? existing
        : [...existing, { key, kind: 'file', mount, path: filePath, title: tabTitle(filePath, mount) }],
    );
    setSelected(mount);
    setActive(key);
  };

  const openTerminal = (mount: string) => {
    const key = `${mount}:terminal`;
    setTabs((existing) =>
      existing.some((tab) => tab.key === key) ? existing : [...existing, { key, kind: 'terminal', mount, title: 'Terminal' }],
    );
    setSelected(mount);
    setActive(key);
  };

  const closeTab = (key: string) => {
    setTabs((existing) => existing.filter((tab) => tab.key !== key));
    setDrafts((existing) => {
      const next = { ...existing };
      delete next[key];
      return next;
    });
    if (active === key) setActive(null);
  };

  const patchDraft = (key: string) => (patch: Partial<Draft>) => {
    setDrafts((existing) => {
      const base: Draft = existing[key] ?? {
        content: '',
        saved: '',
        mtimeMs: null,
        binary: false,
        loading: true,
        error: null,
      };
      return { ...existing, [key]: { ...base, ...patch } };
    });
  };

  const discardDraft = (key: string) => {
    setDrafts((existing) => {
      const next = { ...existing };
      delete next[key];
      return next;
    });
  };

  const importFile = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const failure = await mounts.importConfigs(text);
    if (failure) setNotice(failure);
    else toast(`Imported mounts from ${file.name}`, 'success');
  };

  return (
    <div class="flex h-full min-h-0 w-full bg-paper text-ink">
      {railHidden ? null : (
        <>
          <aside class="flex min-h-0 flex-none flex-col" style={{ width: `${rail.width}px` }}>
            <MountsList
              configs={mounts.configs}
              selected={selected}
              busy={mounts.busy}
              onSelect={select}
              onAdd={() => setDrawer({ open: true, view: null })}
              onEdit={(view) => setDrawer({ open: true, view })}
              onToggle={(view) => void (view.connected ? disconnect(view.name) : connect(view.name))}
              onExport={() => setExportOpen(true)}
              onImport={() => importInput.current?.click()}
              onMcp={() => setMcpOpen(true)}
            />
          </aside>
          <RailSplitter rail={rail} />
        </>
      )}

      <section class="flex min-w-0 flex-1 flex-col">
        {mounts.error ? (
          <div class="p-2">
            <InlineError>{mounts.error}</InlineError>
          </div>
        ) : null}
        {notice ? (
          <div class="flex items-start gap-2 border-b border-ink/10 p-2">
            <span class="min-w-0 flex-1 text-[11px] text-error-text">{notice}</span>
            <Button size="xs" onClick={() => setNotice(null)}>
              Dismiss
            </Button>
          </div>
        ) : null}

        <TabStrip
          tabs={tabs}
          active={active}
          mounts={mounts.configs}
          selected={selected}
          railHidden={railHidden}
          onToggleRail={() => setRailHidden((hidden) => !hidden)}
          onSelectMount={select}
          onBrowse={() => setActive(null)}
          onOpenTab={(tab) => {
            setSelected(tab.mount);
            setActive(tab.key);
          }}
          onCloseTab={closeTab}
        />

        <div class="min-h-0 flex-1">
          <div class={active === null ? 'flex h-full min-h-0 flex-col' : 'hidden'}>
            {current ? (
              <BrowserView
                pluginId={pluginId}
                mount={current}
                path={path}
                onPath={(next) => setPaths((existing) => ({ ...existing, [current.name]: next }))}
                onOpenFile={(filePath) => openFile(current.name, filePath)}
                onOpenTerminal={() => openTerminal(current.name)}
                onEditMount={() => setDrawer({ open: true, view: current })}
                onConnect={() => void connect(current.name)}
                onError={setNotice}
              />
            ) : (
              <div class="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                <span class="text-xs text-ink/60">
                  {mounts.configs.length === 0
                    ? 'Add a mount to browse a server over SSH.'
                    : 'Select a mount on the left.'}
                </span>
                {mounts.configs.length === 0 ? (
                  <Button variant="primary" onClick={() => setDrawer({ open: true, view: null })}>
                    Add mount
                  </Button>
                ) : null}
              </div>
            )}
          </div>

          {tabs.map((tab) => (
            <div key={tab.key} class={active === tab.key ? 'flex h-full min-h-0 flex-col' : 'hidden'}>
              {tab.kind === 'terminal' ? (
                <TerminalView pluginId={pluginId} mount={tab.mount} />
              ) : (
                <EditorViewPanel
                  pluginId={pluginId}
                  mount={tab.mount}
                  path={tab.path ?? ''}
                  draft={drafts[tab.key]}
                  onDraft={patchDraft(tab.key)}
                  onDiscard={() => discardDraft(tab.key)}
                  onCloseTab={() => closeTab(tab.key)}
                />
              )}
            </div>
          ))}
        </div>
      </section>

      <input
        ref={importInput}
        type="file"
        accept="application/json,.json"
        class="hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0] ?? null;
          event.currentTarget.value = '';
          void importFile(file);
        }}
      />

      <ConfigExportDialog
        mounts={mounts}
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        onError={setNotice}
      />

      <McpDialog open={mcpOpen} onClose={() => setMcpOpen(false)} />

      <ConfigDrawer
        open={drawer.open}
        view={drawer.view}
        mounts={mounts}
        onClose={() => setDrawer({ open: false, view: null })}
        onSaved={(name) => {
          setDrawer({ open: false, view: null });
          select(name);
        }}
        onDeleted={(name) => {
          setDrawer({ open: false, view: null });
          if (selected === name) setSelected(null);
          setTabs((existing) => existing.filter((tab) => tab.mount !== name));
        }}
      />
    </div>
  );
}
