/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The process subtree rooted at Kabmo, the daemon brokers and the daemons.
 *
 * The probe only needs processes it will actually show. Walking children from
 * those roots avoids reading task/argv/cwd/rusage for every unrelated process
 * on the machine, and the walk itself is guess-free: the same parent links the
 * whole-table sweep used.
 */
export function collectProcessSubtree(
  roots: readonly number[],
  childrenOf: (pid: number) => readonly number[],
): number[] {
  const seen = new Set<number>();
  const stack: number[] = [];
  for (const root of roots) {
    if (Number.isInteger(root) && root > 0) stack.push(root);
  }
  const out: number[] = [];
  while (stack.length > 0) {
    const pid = stack.pop() as number;
    if (seen.has(pid)) continue;
    seen.add(pid);
    out.push(pid);
    for (const child of childrenOf(pid)) {
      if (Number.isInteger(child) && child > 0 && !seen.has(child)) stack.push(child);
    }
  }
  return out;
}
