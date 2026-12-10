/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which leaf a transcript read should be scoped to.
 *
 * A branched session's JSONL is a tree: the file keeps every branch, and only
 * the live child knows which one is the conversation. `?leafId=` carries the
 * leaf a tree move just selected (`root` is an explicit "before the first
 * prompt"), while every ordinary reload probes the child.
 *
 * `null` means "the start of the conversation, so no messages"; `undefined`
 * means "no leaf known", which keeps the pre-branching file-order read. Only an
 * explicit `?leafId=root` may produce `null`: a child's reply is trusted for a
 * NAMED leaf and nothing else, because a child that does not implement
 * `get_tree` answers with an empty payload — read as omp's own `leafId: null`,
 * it blanked every reloaded transcript (measured on the e2e fixture: the wait
 * card's reload came back with no messages at all).
 */

import { asOmpSession, getLiveSession } from '@/server/lib/omp/rpc/session-registry';

export async function resolveActiveLeaf(
  sessionId: string,
  requested: string | null,
): Promise<string | null | undefined> {
  if (requested !== null) return requested === 'root' ? null : requested;
  const live = asOmpSession(getLiveSession(sessionId));
  if (!live?.isAlive()) return undefined;
  try {
    const tree = await live.proc.sendCommand<{ leafId?: string | null }>({ type: 'get_tree' }, 1_500);
    return typeof tree?.leafId === 'string' ? tree.leafId : undefined;
  } catch {
    // An older child or a wedged command loop: file order is the pre-branching
    // behaviour and must not fail the read.
    return undefined;
  }
}