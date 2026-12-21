/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * An SSH terminal: xterm in the panel, a shell channel on the mount, and an SSE
 * reader between them.
 *
 * Output is never routed through the plugin's realtime topic. That topic hands
 * out one snapshot per publish, and terminal bytes between two publishes would
 * be lost silently — a terminal that drops output is worse than no terminal.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { useRpc } from '@kabmo-labs/kabmo-ui';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import type { ITheme } from '@xterm/xterm';
import { Button } from '@kabmo-labs/kabmo-ui/components';
import { ROUTES } from '../protocol';
import { readTerminalStream, routeUrl } from './api';

export interface TerminalViewProps {
  pluginId: string;
  mount: string;
}

type Status = 'connecting' | 'open' | 'closed' | 'error';

function currentTheme(): ITheme {
  const style = getComputedStyle(document.documentElement);
  const paper = style.getPropertyValue('--theme-paper').trim() || '#0b0b0b';
  const ink = style.getPropertyValue('--theme-ink').trim() || '#e6e6e6';
  const selection = style.getPropertyValue('--theme-ink-25').trim();
  return {
    background: paper,
    foreground: ink,
    cursor: ink,
    cursorAccent: paper,
    selectionBackground: selection || 'rgba(128,128,128,0.3)',
  };
}

export function TerminalView(props: TerminalViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const session = useRef<string | null>(null);
  const [status, setStatus] = useState<Status>('connecting');
  const [message, setMessage] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);

  const openRpc = useRpc<{ mount: string; cols: number; rows: number }, { sessionId: string }>('terminal_open');
  const writeRpc = useRpc<{ sessionId: string; data: string }, { written: boolean }>('terminal_write');
  const resizeRpc = useRpc<{ sessionId: string; cols: number; rows: number }, { resized: boolean }>('terminal_resize');
  const closeRpc = useRpc<{ sessionId: string }, { closed: boolean }>('terminal_close');

  useEffect(() => {
    const win = globalThis.window;
    if (!host.current) return;
    const terminal = new Terminal({
      fontFamily: 'var(--font-mono, ui-monospace, monospace)',
      fontSize: 12,
      cursorBlink: true,
      scrollback: 5000,
      theme: currentTheme(),
      convertEol: false,
    });
    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.open(host.current);
    const onTheme = () => {
      terminal.options.theme = currentTheme();
    };
    window.addEventListener('omp:theme-changed', onTheme);

    const controller = new AbortController();
    setStatus('connecting');
    setMessage(null);

    void (async () => {
      fitAddon.fit();
      const outcome = await openRpc.call({
        mount: props.mount,
        cols: Math.max(20, terminal.cols),
        rows: Math.max(5, terminal.rows),
      });
      if (controller.signal.aborted) return;
      if (!outcome.ok) {
        setStatus('error');
        setMessage(outcome.error.message);
        return;
      }
      const value = outcome.value as { sessionId: string }; // this plugin's own server shape
      session.current = value.sessionId;
      setStatus('open');
      terminal.onData((data) => {
        const id = session.current;
        if (id) void writeRpc.call({ sessionId: id, data });
      });
      await readTerminalStream(
        routeUrl(props.pluginId, ROUTES.terminal, { sessionId: value.sessionId }),
        controller.signal,
        {
          onChunk: (bytes) => terminal.write(bytes),
          onClose: () => {
            setStatus('closed');
            setMessage('The shell session ended.');
          },
          onError: (reason) => {
            setStatus('error');
            setMessage(reason);
          },
        },
      );
    })();

    const observer = new ResizeObserver(() => {
      if (!host.current) return;
      try {
        fitAddon.fit();
      } catch {
        return;
      }
      const id = session.current;
      if (id) void resizeRpc.call({ sessionId: id, cols: terminal.cols, rows: terminal.rows });
    });
    observer.observe(host.current);

    return () => {
      observer.disconnect();
      controller.abort();
      win.removeEventListener('omp:theme-changed', onTheme);
      const id = session.current;
      session.current = null;
      if (id) void closeRpc.call({ sessionId: id });
      terminal.dispose();
    };
  }, [props.pluginId, props.mount, generation]);

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="flex min-h-10 flex-none items-center gap-2 border-b border-ink/10 px-2">
        <span class="font-mono text-[11px] text-ink/70">{props.mount}</span>
        <span
          class={`font-mono text-[10px] ${
            status === 'open'
              ? 'text-success-text'
              : status === 'error'
                ? 'text-error-text'
                : 'text-ink/40'
          }`}
        >
          {status}
        </span>
        {message ? <span class="min-w-0 flex-1 truncate text-[10px] text-ink/50">{message}</span> : null}
        <Button size="xs" className="ml-auto" onClick={() => setGeneration((value) => value + 1)}>
          Reconnect
        </Button>
      </div>
      <div ref={host} class="min-h-0 flex-1 overflow-hidden bg-paper px-1.5 py-1" />
    </div>
  );
}
