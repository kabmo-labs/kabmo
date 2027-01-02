/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * An SSH terminal: ghostty-web in the panel, a shell channel on the mount, and
 * an SSE reader between them.
 *
 * Output is never routed through the plugin's realtime topic: a topic hands out
 * one snapshot per publish, so bytes between two publishes would be lost.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { useRpc } from '@kabmo-labs/kabmo-ui';
import type * as GhosttyWeb from 'ghostty-web';
import type { FitAddon, Ghostty, Terminal } from 'ghostty-web';
import { Button } from '@kabmo-labs/kabmo-ui/components';
import { ROUTES } from '../protocol';
import { readTerminalStream, routeUrl } from './api';
import {
  currentTerminalTheme,
  TERMINAL_FONT_FAMILY,
  TERMINAL_FONT_SIZE,
  TERMINAL_SCROLLBACK_BYTES,
} from './terminal-theme';
import { holdAcrossWrite, watchPointerPress } from './terminal-viewport';

export interface TerminalViewProps {
  pluginId: string;
  mount: string;
}

type Status = 'connecting' | 'open' | 'closed' | 'error';

type TerminalModule = typeof GhosttyWeb;

interface MountedTerminal {
  term: Terminal;
  fit: FitAddon;
}

function disposeTerminal(mounted: MountedTerminal | null): void {
  if (!mounted) return;
  try {
    mounted.term.dispose();
  } catch {}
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
    const hostEl = host.current;
    if (!hostEl) return;
    let disposed = false;
    let module: TerminalModule | null = null;
    let ghostty: Ghostty | null = null;
    let mounted: MountedTerminal | null = null;
    let observer: ResizeObserver | null = null;
    let stream: AbortController | null = null;
    let openedCols = 0;
    let openedRows = 0;
    const pointer = watchPointerPress(hostEl);

    const fitAndAnnounce = (): void => {
      if (disposed || !mounted) return;
      try {
        mounted.fit.fit();
      } catch {
        return;
      }
      const id = session.current;
      if (!id) return;
      const { cols, rows } = mounted.term;
      if (cols === openedCols && rows === openedRows) return;
      openedCols = cols;
      openedRows = rows;
      void resizeRpc.call({ sessionId: id, cols, rows });
    };

    const createTerminal = (cols?: number, rows?: number): MountedTerminal | null => {
      if (disposed || !module || !ghostty) return null;
      const term = new module.Terminal({
        cols,
        rows,
        fontFamily: TERMINAL_FONT_FAMILY,
        fontSize: TERMINAL_FONT_SIZE,
        cursorBlink: true,
        cursorStyle: 'block',
        scrollback: TERMINAL_SCROLLBACK_BYTES,
        theme: currentTerminalTheme(),
        convertEol: false,
        smoothScrollDuration: 0,
        ghostty,
      });
      term.open(hostEl);
      // The WASM allocator reuses pages; clear before the first replay lands.
      term.clear();
      const fit = new module.FitAddon();
      term.loadAddon(fit);
      term.onData((data) => {
        const id = session.current;
        if (id) void writeRpc.call({ sessionId: id, data });
      });
      return { term, fit };
    };

    const onCopy = (event: ClipboardEvent): void => {
      const selection = mounted?.term.getSelection() ?? '';
      if (!selection) return;
      event.preventDefault();
      if (event.clipboardData) event.clipboardData.setData('text/plain', selection);
    };

    const startStream = (id: string, target: Terminal): void => {
      stream?.abort();
      const controller = new AbortController();
      stream = controller;
      void readTerminalStream(
        routeUrl(props.pluginId, ROUTES.terminal, { sessionId: id }),
        controller.signal,
        {
          onChunk: (bytes) => {
            if (controller.signal.aborted || disposed || mounted?.term !== target) return;
            if (bytes.byteLength === 0) return;
            holdAcrossWrite(target, pointer, () => target.write(bytes));
          },
          onClose: () => {
            if (controller.signal.aborted || disposed) return;
            setStatus('closed');
            setMessage('The shell session ended.');
          },
          onError: (reason) => {
            if (controller.signal.aborted || disposed) return;
            setStatus('error');
            setMessage(reason);
          },
        },
      );
    };

    const rebuild = (): void => {
      if (disposed || !module || !ghostty || !mounted) return;
      const cols = mounted.term.cols;
      const rows = mounted.term.rows;
      stream?.abort();
      stream = null;
      // ANSI colors resolve at terminal creation, so a theme switch rebuilds;
      // the new SSE subscription replays the shell's backlog into it.
      disposeTerminal(mounted);
      mounted = createTerminal(cols, rows);
      if (!mounted) return;
      const id = session.current;
      if (id) startStream(id, mounted.term);
      fitAndAnnounce();
    };

    const win = globalThis.window;
    win.addEventListener('omp:theme-changed', rebuild);
    hostEl.addEventListener('copy', onCopy);

    void (async () => {
      setStatus('connecting');
      setMessage(null);
      try {
        // Static import cannot work: ghostty-web carries its WASM as embedded base64,
        // so it must stay out of the SSHFS panel's initial load until a terminal opens.
        module = await import('ghostty-web');
        ghostty = await module.Ghostty.load();
      } catch (error) {
        if (disposed) return;
        setStatus('error');
        setMessage(error instanceof Error ? error.message : String(error));
        return;
      }
      if (disposed) return;
      mounted = createTerminal();
      if (!mounted) return;
      try {
        mounted.fit.fit();
      } catch {}
      observer = new ResizeObserver(() => fitAndAnnounce());
      observer.observe(hostEl);

      const cols = Math.max(20, mounted.term.cols);
      const rows = Math.max(5, mounted.term.rows);
      const outcome = await openRpc.call({ mount: props.mount, cols, rows });
      if (disposed) {
        if (outcome.ok) {
          // The server's terminal_open reply is this plugin's own shape.
          const opened = outcome.value as { sessionId: string };
          void closeRpc.call({ sessionId: opened.sessionId });
        }
        return;
      }
      if (!outcome.ok) {
        setStatus('error');
        setMessage(outcome.error.message);
        return;
      }
      const value = outcome.value as { sessionId: string };
      session.current = value.sessionId;
      openedCols = cols;
      openedRows = rows;
      setStatus('open');
      if (mounted) {
        startStream(value.sessionId, mounted.term);
        fitAndAnnounce();
      }
    })();

    return () => {
      disposed = true;
      win.removeEventListener('omp:theme-changed', rebuild);
      hostEl.removeEventListener('copy', onCopy);
      pointer.stop();
      observer?.disconnect();
      stream?.abort();
      const id = session.current;
      session.current = null;
      if (id) void closeRpc.call({ sessionId: id });
      disposeTerminal(mounted);
      mounted = null;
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
      <div ref={host} class="sshfs-terminal relative min-h-0 flex-1 overflow-hidden bg-paper px-1.5 py-1" />
    </div>
  );
}
