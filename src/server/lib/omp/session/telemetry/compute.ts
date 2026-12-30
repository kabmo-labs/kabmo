import { formatNewSessionTitle } from '@kabmo-labs/kabmo-omp/session-core/default-title';
import { contentProfile } from '@kabmo-labs/kabmo-omp/session-parse/telemetry-blocks';
import { toEpochMs } from '@kabmo-labs/kabmo-omp/session-core/timestamps';
import { isRecord } from '@kabmo-labs/kabmo-guards';
import type { RawMessageItem, SessionContextTelemetry } from '@kabmo-labs/kabmo-app-contracts/context';
import type { OmpMessageEntry, OmpUsage } from '@kabmo-labs/kabmo-omp/contracts/session';
import { CONTEXT_LIMIT, buildInfo, contextAnchorTokens, emptyTelemetry, formatCost, formatTs, textOf, tokensOf } from '@/server/lib/omp/session/telemetry/format';
import { loadModelsWithCache } from '@/server/lib/models/registry.server';
import { scanSessionEntries } from '@kabmo-labs/kabmo-omp/session-telemetry/scan';

/**
 * Below this a request's tokens/second is noise: a cached or instant response
 * divides by almost nothing and reports an absurd rate. Same floor omp's own
 * usage row applies (`pi-tui/overlays/usage-row.ts`).
 */
const MIN_RATE_DURATION_MS = 100;

/**
 * Compute real `SessionContextTelemetry` for a session file (all-zero on
 * unreadable/empty). `rawLimit` caps materialized raw items (0 = none): the
 * panel reads full pages from `computeRawMessagesPage` in ./telemetry-raw.ts.
 *
 * The default is 0 — no raw items — and that is load-bearing rather than
 * tidy: this value is published as the `session:<id>:telemetry` topic, which
 * the navbar ring subscribes to for EVERY open session and the server
 * republishes on every tool call. Measured on a 111-message transcript, the
 * full `rawMessages` list (each item carrying its whole entry as
 * `rawPayload`) was **690 KB of a 691 KB snapshot** — 99.9% of every push,
 * per tool call, per tab. Nothing reads it: the panel pages raw items from
 * `/api/telemetry/raw-messages`, and `/api/telemetry/context` strips them.
 */
export async function computeRealSessionTelemetry(
  filePath: string,
  sessionId: string,
  fallbackTitle?: string,
  rawLimit = 0,
): Promise<SessionContextTelemetry> {
  const defaultTitle = fallbackTitle || 'New Session';

  let header: OmpMessageEntry | undefined;
  let userCount = 0;
  let assistantCount = 0;
  let userChars = 0;
  let assistantChars = 0;
  let toolChars = 0;
  let totalCost = 0;
  let contextAnchor = 0;
  let modelProvider = '';
  let modelId = '';
  let effectiveTitle = '';
  let shortSummary = '', firstUserText = '';
  let lastAsstUsage: OmpUsage | undefined;
  let sumInput = 0;
  let sumOutput = 0;
  let sumCacheRead = 0;
  let sumCacheWrite = 0;
  let sumTotal = 0;
  let sumReasoning = 0;
  // Cache-hit average only counts warmed calls — any assistant call that read
  // zero cache tokens (cold request) is excluded, not just the very first one.
  let cacheAvgInput = 0;
  let cacheAvgCacheRead = 0;
  // omp 19.9.0 marks a reply whose provider omitted the cache-read count
  // (`usage.cacheReadMissing`, Codex Responses): its `cacheRead: 0` is "not
  // reported", and summing it as a real zero understates the session's cache.
  let cacheReadUnmeasured = false;
  let costInput = 0;
  let costOutput = 0;
  let costCacheRead = 0;
  let costCacheWrite = 0;
  let messagesCount = 0;
  const rawMessages: RawMessageItem[] = [];
  let cwd = '';
  // Timing: `duration`/`ttft` are per assistant message; a tool call's span runs
  // from its `tool_execution_start` entry to its `toolResult` timestamp. The
  // join is the same one the chat reload path performs (messages-map.ts), so a
  // call states one duration whichever surface reads it.
  let llmDurationMs = 0;
  let toolDurationMs = 0;
  let ttftSum = 0;
  let ttftCount = 0;
  let lastOutputTokens = 0;
  let lastDurationMs: number | undefined;
  const toolStarts = new Map<string, number>();

  await scanSessionEntries(filePath, (entry, index) => {
    // Modern session files start with a fixed-width title slot line, so the
    // header is never at index 0 when one exists. A filled slot (auto/user
    // rename) outranks the header's own title field.
    if (entry.type === 'title') {
      if (typeof entry.title === 'string' && entry.title.trim()) effectiveTitle = entry.title.trim();
      return;
    }
    if (entry.type === 'session' && !header) {
      header = entry;
      cwd = entry.cwd ?? '';
      if (!effectiveTitle && typeof entry.title === 'string') effectiveTitle = entry.title;
      return;
    }
    if (entry.type === 'compaction' && typeof entry.shortSummary === 'string' && !shortSummary) shortSummary = entry.shortSummary;
    // omp records each call's begin as its own `custom` entry; the result entry
    // carries no duration. The map is exact by call id and costs one entry.
    if (entry.type === 'custom' && entry.customType === 'tool_execution_start') {
      const data = isRecord(entry.data) ? entry.data : undefined;
      const callId = typeof data?.toolCallId === 'string' ? data.toolCallId : undefined;
      if (callId) {
        const startedAt = toEpochMs(data?.startedAt) ?? toEpochMs(entry.timestamp);
        if (startedAt !== undefined) toolStarts.set(callId, startedAt);
      }
      return;
    }
    if (entry.type !== 'message' || !entry.message) return;

    const msg = entry.message;
    const role = msg.role ?? '';
    const text = textOf(msg.content);
    const profile = contentProfile(msg.content);
    const info = buildInfo(entry, msg, cwd, index);
    const tokens = tokensOf(msg.usage);

    // A result closes the span its `tool_execution_start` opened. A call still
    // running when the file was read has no result and adds nothing.
    if (role === 'toolResult') {
      const callId = typeof msg.toolCallId === 'string' ? msg.toolCallId : undefined;
      const startedAt = callId ? toolStarts.get(callId) : undefined;
      const endedAt = toEpochMs(msg.timestamp) ?? toEpochMs(entry.timestamp);
      if (startedAt !== undefined && endedAt !== undefined && endedAt >= startedAt) {
        toolDurationMs += endedAt - startedAt;
      }
    }

    toolChars += profile.toolChars;

    if (role === 'user') {
      userCount++;
      userChars += text.length;
      if (!firstUserText && text.trim()) firstUserText = text.trim();
    } else if (role === 'assistant') {
      assistantCount++;
      assistantChars += text.length;
      if (msg.usage) lastAsstUsage = msg.usage;
      const anchor = contextAnchorTokens(msg);
      if (anchor !== undefined) contextAnchor = anchor;
      const duration = typeof msg.duration === 'number' && Number.isFinite(msg.duration) ? msg.duration : undefined;
      if (duration !== undefined && duration > 0) {
        llmDurationMs += duration;
        lastDurationMs = duration;
        lastOutputTokens = tokens.output;
      }
      if (typeof msg.ttft === 'number' && Number.isFinite(msg.ttft) && msg.ttft > 0) {
        ttftSum += msg.ttft;
        ttftCount += 1;
      }
    }

    if (msg.usage) {
      totalCost += msg.usage.cost?.total ?? 0;
      sumInput += tokens.input;
      sumOutput += tokens.output;
      sumCacheRead += tokens.cacheRead;
      sumCacheWrite += tokens.cacheWrite;
      sumTotal += tokens.total;
      sumReasoning += tokens.reasoning;
      if (msg.usage.cacheReadMissing === true) cacheReadUnmeasured = true;
      if (msg.role === 'assistant' && tokens.cacheRead > 0) {
        cacheAvgInput += tokens.input;
        cacheAvgCacheRead += tokens.cacheRead;
      }
      costInput += msg.usage.cost?.input ?? 0;
      costOutput += msg.usage.cost?.output ?? 0;
      costCacheRead += msg.usage.cost?.cacheRead ?? 0;
      costCacheWrite += msg.usage.cost?.cacheWrite ?? 0;
    }
    if (msg.provider) modelProvider = msg.provider;
    if (msg.model) modelId = msg.model;

    if (role === 'user' || role === 'assistant') {
      messagesCount++;
      // `rawLimit` is a CAP, so 0 means "none" — the guard must not read 0 as
      // "unlimited", which is what it did and what put the whole transcript on
      // the telemetry topic (see the doc above).
      if (rawLimit > 0 && rawMessages.length < rawLimit) {
        const isAssistant = role === 'assistant';
        const snippet = text.slice(0, 70);
        rawMessages.push({
          id: entry.id ?? `m${index}`,
          type: isAssistant ? (profile.parts.length ? profile.parts.join('_') : 'text') : 'user',
          badgeLabel: isAssistant
            ? (profile.parts.length ? profile.parts.join(' + ') : 'text')
            : `user: ${snippet}${text.length > 70 ? '...' : ''}`,
          tokenSummary: isAssistant
            ? `${tokens.input.toLocaleString()} / ${tokens.output.toLocaleString()}`
            : '',
          timestamp: formatTs(entry.timestamp),
          info,
          rawPayload: entry as unknown as Record<string, any>,
        });
      }
    }
  });

  if (messagesCount === 0 && !header && !effectiveTitle) return emptyTelemetry(sessionId, defaultTitle);

  const providerModel = modelProvider && modelId ? `${modelProvider}/${modelId}` : '';

  // Resolve the model's context window from the model registry. Falls back to
  // CONTEXT_LIMIT when the model is not found (provider-only sessions, custom
  // models the registry has never seen, or the process is still booting).
  let contextLimit = CONTEXT_LIMIT;
  try {
    if (modelProvider && modelId) {
      const models = await loadModelsWithCache();
      const modelEntry = models.modelList.find(m =>
        m.provider === modelProvider && m.id === modelId
      );
      if (modelEntry?.contextWindow) contextLimit = modelEntry.contextWindow;
    }
  } catch {
    // Registry unavailable — keep the default fallback.
  }

  const contextUsed = contextAnchor;
  const contextPercent = Math.min(100, Math.max(0, Number(((contextUsed / contextLimit) * 100).toFixed(1))));

  // Distribution: real token categories (input→user, output→assistant, cacheWrite→tool, cacheRead→other); char fallback when no usage.
  const hasUsage = sumInput + sumOutput + sumCacheRead + sumCacheWrite > 0;
  const userTokens = hasUsage ? sumInput : userChars;
  const assistantTokens = hasUsage ? sumOutput : assistantChars;
  const toolTokens = hasUsage ? sumCacheWrite : toolChars;
  const otherTokens = hasUsage ? sumCacheRead : 0;
  const grand = Math.max(1, userTokens + assistantTokens + toolTokens + otherTokens);
  const userPercent = Math.max(0, Math.round((userTokens / grand) * 100));
  const assistantPercent = Math.max(0, Math.round((assistantTokens / grand) * 100));
  const toolPercent = Math.max(0, Math.round((toolTokens / grand) * 100));
  const otherPercent = Math.max(0, 100 - userPercent - assistantPercent - toolPercent);

  const lastTokens = tokensOf(lastAsstUsage);
  const cacheHitPercent = lastAsstUsage && lastTokens.input + lastTokens.output + lastTokens.cacheRead > 0 ? Number(((lastTokens.cacheRead / (lastTokens.input + lastTokens.output + lastTokens.cacheRead)) * 100).toFixed(1)) : 0;
  const cacheHitAverage = cacheAvgInput + cacheAvgCacheRead > 0 ? Number(((cacheAvgCacheRead / (cacheAvgInput + cacheAvgCacheRead)) * 100).toFixed(1)) : 0;

  // Output tokens per second, over the whole request duration — the same
  // arithmetic omp's usage row prints, so the popover and the TUI agree.
  const lastTps = lastDurationMs !== undefined && lastDurationMs > MIN_RATE_DURATION_MS && lastOutputTokens > 0
    ? (lastOutputTokens / lastDurationMs) * 1000
    : undefined;
  const avgTps = llmDurationMs > MIN_RATE_DURATION_MS && sumOutput > 0
    ? (sumOutput / llmDurationMs) * 1000
    : undefined;

  return {
    sessionId,
    sessionTitle: effectiveTitle || shortSummary || firstUserText
      || (header?.timestamp ? formatNewSessionTitle(new Date(header.timestamp)) : defaultTitle),
    modelId: providerModel,
    modelName: providerModel,
    timestamp: formatTs(header?.timestamp),
    contextUsed,
    contextLimit,
    contextPercent,
    messagesCount,
    userCount,
    assistantCount,
    totalCost,
    costFormatted: formatCost(totalCost),
    timing: {
      llmMs: Math.round(llmDurationMs),
      toolMs: Math.round(toolDurationMs),
      ...(ttftCount > 0 ? { ttftAvgMs: Math.round(ttftSum / ttftCount) } : {}),
      ...(lastTps !== undefined ? { lastTps } : {}),
      ...(avgTps !== undefined ? { avgTps } : {}),
    },
    cacheHitAverage,
    costBreakdown: { input: costInput, output: costOutput, cacheRead: costCacheRead, cacheWrite: costCacheWrite, total: totalCost },
    // Only when a call actually reported usage: a transcript with messages but
    // no usage has no measured totals, and zeros would read as "nothing ran".
    ...(hasUsage
      ? {
          totals: {
            total: sumTotal,
            input: sumInput,
            cacheRead: sumCacheRead,
            cacheWrite: sumCacheWrite,
            output: sumOutput,
            reasoning: sumReasoning,
            ...(cacheReadUnmeasured ? { cacheReadUnmeasured: true } : {}),
          },
        }
      : {}),
    lastMessage: {
      input: lastTokens.input,
      output: lastTokens.output,
      reasoning: lastTokens.reasoning,
      cacheRead: lastTokens.cacheRead,
      cacheWrite: lastTokens.cacheWrite,
      cacheHitPercent,
    },
    distribution: {
      userTokens,
      userPercent,
      assistantTokens,
      assistantPercent,
      toolTokens,
      toolPercent,
      otherTokens,
      otherPercent,
    },
    // Held to `rawLimit` items — the panel pages via computeRawMessagesPage.
    rawMessages,
  };
}
