/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Merge one provider draft over the entry already in `models.yml`.
 *
 * The entry on disk is the BASE: keys Kabmo does not model (`type`, `compat`,
 * `headers`, a hand-written `discovery`) survive a re-add or an edit. The
 * draft then wins for the fields the form owns (endpoint, dialect, models), and
 * `pickExisting` restores the user's own credentials/name.
 *
 * `models` is the provider's own list, so the draft REPLACES it — but an id
 * that survives keeps its per-model fields (`contextWindow`, `compat`,
 * `thinking`, …). Rewriting a row to `{id}` silently dropped every option a
 * user had set by hand.
 */

import { asRecord, pickExisting } from './provider-entry';

/** One provider's model rows, keyed by the id each row declares. */
function modelsById(value: unknown): Map<string, Record<string, unknown>> {
  const byId = new Map<string, Record<string, unknown>>();
  for (const row of Array.isArray(value) ? value : []) {
    const record = asRecord(row);
    if (typeof record.id === 'string' && record.id) byId.set(record.id, record);
  }
  return byId;
}

export function mergeProviderEntry(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
  replaced: boolean,
): Record<string, unknown> {
  const merged = {
    ...(replaced ? existing : {}),
    ...incoming,
    ...(replaced ? pickExisting(existing, incoming) : {}),
  };
  if (Array.isArray(incoming.models)) {
    const byId = modelsById(existing.models);
    merged.models = incoming.models.map((row) => {
      const record = asRecord(row);
      const previous = typeof record.id === 'string' ? byId.get(record.id) : undefined;
      return previous ? { ...previous, ...record } : row;
    });
  } else if (incoming.models && typeof incoming.models === 'object') {
    const previous = asRecord(existing.models);
    const next = asRecord(incoming.models);
    for (const id of Object.keys(next)) {
      next[id] = { ...asRecord(previous[id]), ...asRecord(next[id]) };
    }
    merged.models = next;
  }
  return merged;
}
