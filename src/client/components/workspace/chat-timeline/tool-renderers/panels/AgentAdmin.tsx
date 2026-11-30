/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The card for the agent's own control plane.
 *
 * `agent_admin` is the renderer family for tools that manipulate the agent
 * (background tasks, subagents, schedules, messages), which antigravity sends
 * with no result payload. The card therefore draws the ARGUMENTS as structure —
 * action, target, brief — and says when a result was not reported, instead of
 * rendering a guessed Bash/Task body or an unreadable JSON document.
 *
 * The agent's ask is NOT one of these verbs: it has its own card (`ask-panel`),
 * which is the one place the questions and their answer channel are drawn.
 */

import type { ToolCallData } from '@/shared/types';
import { FallbackOutput } from '@/client/components/workspace/chat-timeline/tool-renderers/shared/FallbackOutput';
import { agentAdminView } from '@/client/components/workspace/chat-timeline/tool-renderers/panels/agent-admin-rows';

export function AgentAdmin({ tool }: { tool: ToolCallData }) {
  const view = agentAdminView(tool);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/45">
          {view.title}
        </span>
        {view.action && (
          <span className="rounded bg-ink/5 px-1.5 py-0.2 font-mono text-[10px] text-ink/60">
            {view.action}
          </span>
        )}
      </div>

      {view.fields.map((field) => (
        field.block ? (
          <div key={field.label} className="space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
              {field.label}
            </div>
            <pre className="max-h-64 overflow-auto rounded-lg border border-ink/8 bg-canvas/40 px-3 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words text-ink/80 select-text">
              {field.value}
            </pre>
          </div>
        ) : (
          <div key={field.label} className="flex items-start gap-2 text-[11.5px]">
            <span className="w-24 shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
              {field.label}
            </span>
            <span
              className={field.mono
                ? 'min-w-0 flex-1 break-all font-mono text-[11px] text-ink/80 select-text'
                : 'min-w-0 flex-1 whitespace-pre-wrap text-ink/80 select-text'}
            >
              {field.value}
            </span>
          </div>
        )
      ))}

      {view.note && (
        <p className="text-[10.5px] leading-relaxed text-ink/45">{view.note}</p>
      )}

      {tool.output && <FallbackOutput text={tool.output} />}
    </div>
  );
}
