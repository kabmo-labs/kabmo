/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * How an agent reaches the mounts: automatic inside Kabmo, one copied JSON
 * document outside it.
 */

import { useEffect } from 'preact/hooks';
import { useRpc } from '@kabmo-labs/kabmo-ui';
import { Button, CopyButton, Dialog } from '@kabmo-labs/kabmo-ui/components';
import type { McpConfigView } from '../protocol';

export interface McpDialogProps {
  open: boolean;
  onClose: () => void;
}

export function McpDialog(props: McpDialogProps) {
  const info = useRpc<null, McpConfigView>('mcp_config');

  useEffect(() => {
    if (props.open) void info.call(null);
  }, [props.open]);

  if (!props.open) return null;

  return (
    <Dialog
      title="Agent access (MCP)"
      onClose={props.onClose}
      footer={<Button onClick={props.onClose}>Close</Button>}
      maxWidthClass="max-w-lg"
    >
      <div class="flex flex-col gap-3 p-4 text-xs text-ink">
        <p class="m-0 leading-relaxed text-ink/70">
          Kabmo injects this server into chat sessions automatically as{' '}
          <code class="font-mono">sshfs:files</code>: omp receives it in the session's{' '}
          <code class="font-mono">mcp.json</code>, and ACP harnesses receive it on session/new. No
          registration is needed inside Kabmo.
        </p>
        {info.pending && !info.value ? <span class="text-ink/50">Loading…</span> : null}
        {info.error ? <span class="text-error-text">{info.error.message}</span> : null}
        {info.value ? (
          <>
            <p class="m-0 leading-relaxed text-ink/70">
              For a standalone omp CLI or another harness whose config Kabmo does not own, add this to
              its MCP config (omp: <code class="font-mono">~/.omp/agent/mcp.json</code>):
            </p>
            <pre class="m-0 overflow-x-auto rounded border border-ink/10 bg-ink/5 p-2 font-mono text-[10px] leading-relaxed">
              {info.value.configJson}
            </pre>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-[10px] text-ink/50">
                Tools: {info.value.tools.join(', ')}
              </span>
              <CopyButton text={info.value.configJson} label="Copy config" />
            </div>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}
