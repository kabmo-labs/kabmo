/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The live prompt behind the current request: the composed system prompt and
 * every tool definition, as omp reports them.
 *
 * Read-only and snapshot-only (`/context` in the TUI is the same): reopening
 * the view re-reads; there is no live subscription, because the prompt changes
 * at request build time, not on every frame.
 */

import { useEffect, useState } from 'preact/hooks';
import { Loader2 } from 'lucide-preact';

interface PromptTool {
  name: string;
  description: string;
  parameters: unknown;
}

interface PromptSnapshot {
  available: boolean;
  reason?: string;
  systemPrompt?: string[];
  tools?: PromptTool[];
  model?: { id?: string; provider?: string; name?: string } | null;
  thinkingLevel?: string | null;
  contextUsage?: { tokens?: number; contextWindow?: number; percent?: number } | null;
}

interface PromptViewProps {
  sessionId: string | null;
  refreshKey: number;
}

function formatNumber(value: number | undefined): string {
  return typeof value === 'number' ? value.toLocaleString() : '—';
}

export function PromptView({ sessionId, refreshKey }: PromptViewProps) {
  const [snapshot, setSnapshot] = useState<PromptSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setSnapshot(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/telemetry/prompt?sessionId=${encodeURIComponent(sessionId)}`)
      .then(async (res) => ({ ok: res.ok, body: (await res.json().catch(() => null)) as PromptSnapshot | null }))
      .then(({ ok, body }) => {
        if (cancelled) return;
        if (!ok || !body) {
          setError('Could not read the live prompt.');
          return;
        }
        setSnapshot(body);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not read the live prompt.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, refreshKey]);

  if (!sessionId) {
    return <p className="text-[11.5px] text-ink/50">No session selected.</p>;
  }
  if (loading && !snapshot) {
    return (
      <div className="flex items-center gap-2 py-6 text-[11.5px] text-ink/50">
        <Loader2 size={14} className="animate-spin" /> Reading the live prompt…
      </div>
    );
  }
  if (error) {
    return <p role="alert" className="rounded border border-error/30 bg-error/10 px-2 py-1.5 text-[11px] text-error-text">{error}</p>;
  }
  if (!snapshot) return null;
  if (!snapshot.available) {
    return (
      <div className="rounded-lg border border-ink/10 bg-canvas/60 px-3 py-2 text-[11.5px] leading-relaxed text-ink/60">
        {snapshot.reason ?? 'The live prompt is unavailable.'}
      </div>
    );
  }

  const systemPrompt = snapshot.systemPrompt ?? [];
  const tools = snapshot.tools ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono text-ink/55">
        <span className="rounded bg-ink/10 px-1.5 py-0.5">
          {snapshot.model?.name ?? snapshot.model?.id ?? 'model unknown'}
        </span>
        {snapshot.thinkingLevel && <span className="rounded bg-ink/10 px-1.5 py-0.5">{snapshot.thinkingLevel}</span>}
        <span>
          {formatNumber(snapshot.contextUsage?.tokens)} / {formatNumber(snapshot.contextUsage?.contextWindow)} tok
        </span>
      </div>

      <section>
        <h3 className="mb-1.5 text-xs font-semibold text-ink/80">
          System prompt <span className="font-normal text-ink/45">({systemPrompt.length} block{systemPrompt.length === 1 ? '' : 's'})</span>
        </h3>
        {systemPrompt.length === 0 ? (
          <p className="text-[11px] text-ink/45">The agent reported no system prompt.</p>
        ) : (
          <div className="space-y-1.5">
            {systemPrompt.map((block, index) => (
              <details key={index} open={index === 0} className="rounded border border-ink/10 bg-canvas/50">
                <summary className="cursor-pointer select-none px-2 py-1 text-[11px] text-ink/65">
                  Block {index + 1} · {block.length.toLocaleString()} chars
                </summary>
                <pre className="max-h-64 overflow-auto scrollbar-overlay-container whitespace-pre-wrap break-words px-2 pb-2 font-mono text-[10.5px] leading-relaxed text-ink/75">
                  {block}
                </pre>
              </details>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="mb-1.5 text-xs font-semibold text-ink/80">
          Tools <span className="font-normal text-ink/45">({tools.length})</span>
        </h3>
        {tools.length === 0 ? (
          <p className="text-[11px] text-ink/45">The agent reported no tool definitions.</p>
        ) : (
          <div className="space-y-1">
            {tools.map((tool) => (
              <details key={tool.name} className="rounded border border-ink/10 bg-canvas/50">
                <summary className="cursor-pointer select-none px-2 py-1 font-mono text-[11px] text-ink/75">
                  {tool.name}
                </summary>
                <div className="space-y-1.5 px-2 pb-2">
                  {tool.description && (
                    <p className="whitespace-pre-wrap text-[10.5px] leading-relaxed text-ink/60">{tool.description}</p>
                  )}
                  {tool.parameters != null && (
                    <pre className="max-h-48 overflow-auto scrollbar-overlay-container whitespace-pre-wrap break-words font-mono text-[10px] leading-relaxed text-ink/60">
                      {JSON.stringify(tool.parameters, null, 2)}
                    </pre>
                  )}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}