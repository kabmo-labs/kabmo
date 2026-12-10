/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The session tree as the web client draws it: one flat, pre-ordered list of
 * rows plus the active leaf.
 *
 * omp exposes two shapes for the same fact — a live child answers `get_tree`
 * with nested `SessionTreeNode`s, while a session with no process is only a
 * JSONL file. Both funnel through this module so the overlay cannot render one
 * and silently disagree with the other about depth, labels or the active path.
 *
 * A row carries only what a picker needs. Entry payloads stay on disk: a
 * 2,000-entry session's assistant messages would otherwise cross the wire twice
 * (tree + transcript) for text the row shows at 200 characters.
 */

import { parseJsonlLenient } from '@kabmo-labs/kabmo-omp/session-core/jsonl';

/** One rendered line of the tree navigator. */
export interface SessionTreeRow {
  id: string;
  parentId: string | null;
  depth: number;
  type: string;
  /** `user` / `assistant` / `toolResult` for message entries. */
  role?: string;
  /** Display text, bounded like omp's own search preview. */
  text: string;
  timestamp?: string;
  label?: string;
  /** On the root→leaf path, so the caller can mark the active branch. */
  onPath: boolean;
  childCount: number;
  /** Coarse class the client filters on. */
  kind: 'message' | 'notice' | 'summary' | 'meta';
}

export interface SessionTreeView {
  rows: SessionTreeRow[];
  leafId: string | null;
}

interface TreeEntry {
  id: string;
  parentId: string | null;
  type: string;
  timestamp?: string;
  role?: string;
  text: string;
  kind: SessionTreeRow['kind'];
  activeLeafId?: string | null;
}

const META_TYPES: Record<string, true> = {
  label: true,
  model_change: true,
  thinking_level_change: true,
  model_usage: true,
  service_tier_change: true,
  sampling_change: true,
  title_change: true,
  credential_pin: true,
  session_init: true,
  ttsr_injection: true,
  mode_change: true,
  reset_boundary: true,
};

const PREVIEW_CHARS = 120;

function contentText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts: string[] = [];
  for (const block of content) {
    if (!block || typeof block !== 'object') continue;
    const record = block as Record<string, unknown>;
    if (record.type === 'text' && typeof record.text === 'string') parts.push(record.text);
    else if (record.type === 'toolCall' && typeof record.name === 'string') parts.push(`[${record.name}]`);
  }
  return parts.join(' ');
}

/** Collapse newlines and bound the row's text. One line per entry is the
 *  picker's whole layout. */
function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > PREVIEW_CHARS ? `${flat.slice(0, PREVIEW_CHARS - 1)}…` : flat;
}

function entryFromRecord(record: Record<string, unknown>): TreeEntry | null {
  const id = typeof record.id === 'string' ? record.id : '';
  if (!id) return null;
  const type = typeof record.type === 'string' ? record.type : 'unknown';
  const parentId = typeof record.parentId === 'string' ? record.parentId : null;
  const timestamp = typeof record.timestamp === 'string' ? record.timestamp : undefined;
  const activeLeafId = record.activeLeafId === null || typeof record.activeLeafId === 'string'
    ? (record.activeLeafId as string | null)
    : undefined;
  // The file header is not a conversation node; its id is the session id and
  // would otherwise appear as a selectable root.
  if (type === 'session') return null;

  if (type === 'message') {
    const message = record.message && typeof record.message === 'object'
      ? record.message as Record<string, unknown>
      : {};
    const role = typeof message.role === 'string' ? message.role : undefined;
    let text = contentText(message.content);
    if (!text && typeof message.toolName === 'string') text = `[${message.toolName}]`;
    if (!text && typeof message.toolCallId === 'string') text = '[tool result]';
    return { id, parentId, type, timestamp, role, text: preview(text), kind: 'message', activeLeafId };
  }
  if (type === 'custom_message') {
    return {
      id, parentId, type, timestamp,
      text: preview(contentText(record.content)),
      kind: 'notice',
      activeLeafId,
    };
  }
  if (type === 'branch_summary' || type === 'compaction') {
    const summary = typeof record.summary === 'string' ? record.summary : '';
    return { id, parentId, type, timestamp, text: preview(summary || `[${type}]`), kind: 'summary', activeLeafId };
  }
  if (META_TYPES[type]) {
    return { id, parentId, type, timestamp, text: `[${type}]`, kind: 'meta', activeLeafId };
  }
  return { id, parentId, type, timestamp, text: `[${type}]`, kind: 'meta', activeLeafId };
}

function labelsFromRecords(records: Record<string, unknown>[]): Map<string, string | undefined> {
  const labels = new Map<string, string | undefined>();
  for (const record of records) {
    if (record.type !== 'label' || typeof record.targetId !== 'string') continue;
    labels.set(record.targetId, typeof record.label === 'string' ? record.label : undefined);
  }
  return labels;
}

/** The leaf a file implies on reopen: the last entry's recorded leaf, or the
 *  entry itself when it captured none. Matches omp's own replay rule. */
export function leafFromRecords(records: Record<string, unknown>[]): string | null {
  for (let index = records.length - 1; index >= 0; index -= 1) {
    const record = records[index];
    if (record?.activeLeafId !== undefined) {
      return record.activeLeafId === null ? null : String(record.activeLeafId);
    }
    if (typeof record?.id === 'string') return record.id;
  }
  return null;
}

interface Node {
  entry: TreeEntry;
  children: Node[];
}

function flatten(nodes: Node[], onPath: Set<string>, labels: Map<string, string | undefined>, out: SessionTreeRow[], depth = 0): void {
  for (const node of nodes) {
    const { entry } = node;
    out.push({
      id: entry.id,
      parentId: entry.parentId,
      depth,
      type: entry.type,
      role: entry.role,
      text: entry.text,
      timestamp: entry.timestamp,
      label: labels.get(entry.id),
      onPath: onPath.has(entry.id),
      childCount: node.children.length,
      kind: entry.kind,
    });
    flatten(node.children, onPath, labels, out, depth + 1);
  }
}

function pathToLeaf(parentById: Map<string, string | null>, leafId: string | null): Set<string> {
  const path = new Set<string>();
  let current = leafId;
  // A cycle in a corrupt file must not hang the reader.
  for (let guard = 0; current && guard < 100_000; guard += 1) {
    if (path.has(current)) break;
    path.add(current);
    current = parentById.get(current) ?? null;
  }
  return path;
}

/** Build the view from a session file's records. */
export function sessionTreeFromRecords(
  records: Record<string, unknown>[],
  leafId?: string | null,
): SessionTreeView {
  const labels = labelsFromRecords(records);
  const entries: TreeEntry[] = [];
  const parentById = new Map<string, string | null>();
  for (const record of records) {
    const entry = entryFromRecord(record);
    if (!entry) continue;
    entries.push(entry);
    parentById.set(entry.id, entry.parentId);
  }
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const roots: Node[] = [];
  const childrenById = new Map<string, Node[]>();
  const nodeById = new Map<string, Node>();
  for (const entry of entries) {
    const node: Node = { entry, children: [] };
    nodeById.set(entry.id, node);
    if (entry.parentId && byId.has(entry.parentId)) {
      const siblings = childrenById.get(entry.parentId) ?? [];
      siblings.push(node);
      childrenById.set(entry.parentId, siblings);
    } else {
      roots.push(node);
    }
  }
  for (const node of nodeById.values()) node.children = childrenById.get(node.entry.id) ?? [];
  // Children in timestamp order, as omp's selector sorts them. The sort is on
  // the node list, not the roots: a root has no timestamp to compare with and
  // keeps file order.
  for (const siblings of childrenById.values()) {
    siblings.sort((a, b) => (a.entry.timestamp ?? '').localeCompare(b.entry.timestamp ?? ''));
  }
  const resolvedLeaf = leafId === undefined ? leafFromRecords(records) : leafId;
  const rows: SessionTreeRow[] = [];
  flatten(roots, pathToLeaf(parentById, resolvedLeaf), labels, rows);
  return { rows, leafId: resolvedLeaf };
}

/** Build the view from a live child's nested `get_tree` payload. */
export function sessionTreeFromNodes(
  nodes: unknown,
  leafId: string | null,
): SessionTreeView {
  const roots = Array.isArray(nodes) ? nodes : [];
  const labels = new Map<string, string | undefined>();
  const toNodes = (raw: unknown): Node[] => {
    if (!Array.isArray(raw)) return [];
    const out: Node[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const record = item as Record<string, unknown>;
      const entryRecord = record.entry && typeof record.entry === 'object'
        ? record.entry as Record<string, unknown>
        : null;
      if (!entryRecord) continue;
      const entry = entryFromRecord(entryRecord);
      if (!entry) continue;
      if (typeof record.label === 'string') labels.set(entry.id, record.label);
      out.push({ entry, children: toNodes(record.children) });
    }
    return out;
  };
  const tree = toNodes(roots);
  const parentById = new Map<string, string | null>();
  const walk = (list: Node[]): void => {
    for (const node of list) {
      parentById.set(node.entry.id, node.entry.parentId);
      walk(node.children);
    }
  };
  walk(tree);
  const rows: SessionTreeRow[] = [];
  flatten(tree, pathToLeaf(parentById, leafId), labels, rows);
  return { rows, leafId };
}

/** Parse a session file into the view without a running child. */
export function sessionTreeFromFileText(text: string, leafId?: string | null): SessionTreeView {
  return sessionTreeFromRecords(parseJsonlLenient<Record<string, unknown>>(text), leafId);
}
