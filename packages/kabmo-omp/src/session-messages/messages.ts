/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Read-only full-JSONL loader for a single oh-my-pi session file, mapping the
 * omp message stream to Kabmo ChatMessageData shape so the chat timeline
 * renders faithfully (thinking accordions, tool calls with their results,
 * assistant text, user turns).
 *
 * omp writes one JSONL entry per message turn, but a single assistant entry
 * may hold several blocks: thinking, toolCall, toolResult and text. The
 * mapping below:
 *   - turns each omp "message" entry into one ChatMessageData
 *   - lifts `thinking` blocks into msg.thinking
 *   - lifts `toolCall` blocks into msg.toolCalls (ToolCallData)
 *   - pairs toolResult blocks with the toolCallId of their tool call and folds
 *     their text into that tool's `output` (skipping image/refusal payloads)
 *   - joins text blocks into msg.content
 */

import { parseJsonlLenient } from '@kabmo-labs/kabmo-omp/session-core/jsonl';
import { normalizeThinkingLevel } from '@kabmo-labs/kabmo-model-contracts/thinking-levels';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';
import { collectToolOutputs, noticeFromCustomMessage, toChatMessage, type SequenceState } from '@kabmo-labs/kabmo-omp/messages-map';
import type { OmpMessageEntry } from '@kabmo-labs/kabmo-omp/session-parse/messages-parse';
import { operatorTitleFromEntry } from '@kabmo-labs/kabmo-omp/operator-title';
import { normalizeMessageTools } from '@kabmo-labs/kabmo-chat/tool/normalize';
import { readBlobRef } from './blobs.server';
import { MAX_SESSION_LOAD_BYTES } from './limits';

/** omp expands `/skill:<name>` into a `custom_message` record and stores no
 *  user message for it, so Kabmo reconstructs the bubble from it.
 *
 *  The bubble text comes from the SAME rule the sidebar row and the title use
 *  (`operatorTitleFromEntry`) — `/skill:<name>` plus the operator's args — so
 *  the timeline, the sidebar and the header cannot show three spellings of one
 *  turn. It read `/skill:<name>` alone before, which dropped the args the user
 *  had typed and disagreed with omp's own chip. */
function skillUserMessageFromRecord(record: Record<string, unknown>): ChatMessageData | null {
  const content = operatorTitleFromEntry(record);
  if (!content) return null;
  const parsed = typeof record.timestamp === 'string' ? new Date(record.timestamp) : undefined;
  const time = parsed && !Number.isNaN(parsed.getTime())
    ? parsed.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    : undefined;
  return {
    id: typeof record.id === 'string' ? record.id : `skill-${Date.now()}`,
    role: 'user',
    content,
    date: time ? `Today, ${time}` : undefined,
    timestamp: time,
  };
}

/** The records on the root→leaf path, in conversation order.
 *
 *  omp's session file is a tree; an entry keeps its `parentId`, so a branch
 *  left by a rewrite stays in the file after the leaf moves. The timeline must
 *  show the PATH, not every record ever written, or a tree navigation would
 *  paint both branches at once.
 *
 *  Returns the input unchanged when the leaf is unknown: a corrupt or older
 *  file must keep the old faithful-file-order behaviour rather than render
 *  nothing. */
function leafPathRecords(
  records: Record<string, unknown>[],
  leafId: string,
): Record<string, unknown>[] {
  const byId = new Map<string, Record<string, unknown>>();
  for (const record of records) {
    if (typeof record?.id === 'string') byId.set(record.id, record);
  }
  if (!byId.has(leafId)) return records;
  const path: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  let current: string | null = leafId;
  while (current && !seen.has(current)) {
    const record = byId.get(current);
    if (!record) break;
    seen.add(current);
    path.push(record);
    current = typeof record.parentId === 'string' ? record.parentId : null;
  }
  return path.reverse();
}

/**
 * A session file has no single order when it branched: the JSONL is a tree,
 * and the live child's leaf decides which path is the conversation. `leafId`
 * (from `get_tree`) scopes the read to that path; absent, the loader keeps
 * returning every record in file order.
 */
export async function loadSessionMessages(
  filePath: string,
  options: { liveRun?: boolean; leafId?: string | null } = {},
): Promise<ChatMessageData[]> {
  // An explicit NULL leaf is the start of the conversation, not "no scope".
  // Returning file order there would resurrect the branch a tree move just
  // left (a user row at the root rewinds past itself).
  if (options.leafId === null) return [];
  try {
    const file = Bun.file(filePath);
    if ((await file.stat()).size > MAX_SESSION_LOAD_BYTES) return [];
  } catch {
    return [];
  }

  let body: string;
  try {
    body = await Bun.file(filePath).text();
  } catch {
    return [];
  }

  const parsed = parseJsonlLenient<Record<string, unknown>>(body);
  const scoped = options.leafId ? leafPathRecords(parsed, options.leafId) : parsed;
  // `/clear` appends a boundary instead of deleting history. The visible
  // transcript (and what the model sees) starts after the latest one; the
  // JSONL keeps the rest for export. Slicing before the mapper also keeps
  // pre-reset tool outputs from pairing with post-reset calls.
  let boundary = -1;
  for (let index = 0; index < scoped.length; index += 1) {
    if (scoped[index]?.type === 'reset_boundary') boundary = index;
  }
  const records = boundary >= 0 ? scoped.slice(boundary + 1) : scoped;
  const state: SequenceState = { messages: [], outputsByCall: collectToolOutputs(records) };
  // omp records the thinking level as separate `thinking_level_change` entries
  // (session state), not as a per-message field. Walk the records in order and
  // stamp the level in effect onto each assistant turn so the footer shows the
  // level that actually served it — not the last level used in the session.
  let currentLevel: string | undefined;
  const levelFor = (record: Record<string, unknown>): string | undefined => {
    if (record?.type === 'thinking_level_change') {
      currentLevel = normalizeThinkingLevel(record.thinkingLevel);
    }
    return currentLevel;
  };

  for (const record of records) {
    const level = levelFor(record);
    if (record?.type === 'custom_message' && record.customType === 'skill-prompt') {
      const skillMsg = skillUserMessageFromRecord(record);
      if (skillMsg) {
        state.messages.push(skillMsg);
        continue;
      }
    }
    if (record?.type === 'custom_message' || record?.type === 'custom') {
      const notice = noticeFromCustomMessage(record);
      if (notice) state.messages.push(notice);
      continue;
    }
    if (record?.type !== 'message') continue;
    const mapped = toChatMessage(record as unknown as OmpMessageEntry);
    if (!mapped) continue;
    if (level !== undefined && mapped.role !== 'user') {
      mapped.thinkingLevel = level;
    }
    // Fold the collected outputs into this message's tool calls.
    if (mapped.toolCalls?.length) {
      mapped.toolCalls = mapped.toolCalls.map((call) => {
        const collected = state.outputsByCall.get(call.id);
        const images = call.images ?? collected?.images;
        // A call with no result entry yet is only RUNNING when the run is
        // actually live (see `liveRun`); its empty output is "not written yet"
        // rather than an answer. Reporting it as a settled success drew a
        // blocking `wait` as a finished call with nothing in it.
        const pending = collected?.pending === true && options.liveRun === true;
        return {
          ...call,
          output: pending ? undefined : call.output || collected?.output || undefined,
          details: (call.details || collected?.details || undefined) as Record<string, any> | undefined,
          ...(collected?.durationMs !== undefined ? { durationMs: collected.durationMs } : {}),
          ...(collected?.startedAt !== undefined ? { startedAt: collected.startedAt } : {}),
          ...(images && images.length > 0 ? { images } : {}),
          status: pending ? 'running' : collected?.isError ? 'error' : call.status,
        };
      });
    }
    // A stored transcript carries no `render` (the wire block that had one is
    // gone), so the SAME server resolver runs here — after `details` and the
    // paired output are attached, because the classification reads both.
    state.messages.push(normalizeMessageTools(mapped));
  }
  await resolveImageBlobs(state.messages);
  return state.messages;
}

/**
 * Replace `blob:sha256:` image references with the bytes they point at.
 *
 * omp externalizes a large attached image out of the session JSONL: the entry
 * keeps the ref, the bytes go to the blob store. Only omp's own loader resolves
 * them, so a reloaded Kabmo session used to render
 * `data:image/png;base64,blob:sha256:…` — a data URL whose payload is the ref
 * string, which the browser cannot decode. The ref itself is dropped once
 * resolved; an unresolvable one leaves the attachment with no preview rather
 * than a broken image.
 */
async function resolveImageBlobs(messages: ChatMessageData[]): Promise<void> {
  const pending: Promise<void>[] = [];
  for (const message of messages) {
    for (const attachment of message.attachments ?? []) {
      // `blobRef` rides the attachment only until the bytes are read back; it is
      // not part of the public attachment shape, so narrow before touching it.
      if (!('blobRef' in attachment) || typeof attachment.blobRef !== 'string') continue;
      const ref = attachment.blobRef;
      delete attachment.blobRef;
      pending.push(
        readBlobRef(ref).then((bytes) => {
          if (bytes) {
            attachment.preview = `data:${attachment.type ?? 'image/png'};base64,${bytes.toString('base64')}`;
          }
        }),
      );
    }
  }
  await Promise.all(pending);
}
