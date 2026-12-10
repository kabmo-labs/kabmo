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
 * means "no leaf known", which keeps the pre-branching file-order read.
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
    return tree?.leafId ?? null;
  } catch {
    // An older child or a wedged command loop: file order is the pre-branching
    // behaviour and must not fail the read.
    return undefined;
  }
}