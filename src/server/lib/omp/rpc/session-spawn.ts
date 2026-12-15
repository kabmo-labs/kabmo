/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One omp RPC spawn attempt: build the child, wait for readiness, register it.
 *
 * Split out of `session-registry.ts` so that map stays under the repo's
 * per-file ceiling. The registry owns identity and the lease; this file owns
 * the process's construction, so every spawn path that needs a child (a resume,
 * the model-recovery retry inside `startRpcSession`) shares one builder.
 */

import { RpcProcess } from '@kabmo-labs/kabmo-omp/rpc-process/process';
import { buildSessionSpawnArgs, type SessionPromptArgs } from '@/server/lib/omp/rpc/spawn-args';
import { AgentSessionWrapper } from '@/server/lib/omp/rpc/manager';
import { syncDiscoveryRootsWatch } from '@/server/lib/omp/config/roots-watch.server';
import { emitRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';
import { recordSpawnProvenance } from '@/server/lib/omp/rpc/spawn-provenance';
import { registerSpawnedSession } from '@/server/lib/omp/rpc/session-registration';
import { sessionMcpSpawn } from '@/server/lib/omp/rpc/spawn-mcp';
import { noteHarnessLease } from '@kabmo-labs/kabmo-harness/lease/session-lease.server';
import { acquireSessionLease } from '@/server/lib/omp/session/ownership.server';
import { claimHarness } from '@kabmo-labs/kabmo-harness/registry';
import { saveHarnessSession } from '@kabmo-labs/kabmo-harness/session/session-store.server';
import { loadSessionApproveAll } from '@kabmo-labs/kabmo-session/approval';
import type { ApprovalMode } from '@kabmo-labs/kabmo-omp/access-mode';
import type { SelectedModel } from '@kabmo-labs/kabmo-model-contracts/models';
import type { LiveSession } from '@/server/lib/omp/rpc/session-registry';

/** One spawn attempt: build the child, wait for it to be ready, register it. */
export async function spawnOnce(
  registry: Map<string, LiveSession>,
  sessionId: string,
  sessionFile: string,
  cwd: string,
  recordedCwd: string | null | undefined,
  approvalMode: ApprovalMode | undefined,
  modeEnv: Record<string, string> | undefined,
  resumeModel?: SelectedModel | undefined,
  promptArgs?: SessionPromptArgs,
): Promise<{ session: AgentSessionWrapper; realSessionId: string }> {
  const holder: { wrapper?: AgentSessionWrapper } = {};
  // MCP is a SPAWN property for omp: it reads `mcp.json` once (see `spawn-mcp.ts`).
  const mcp = await sessionMcpSpawn(sessionId, cwd, modeEnv);
  const proc = new RpcProcess({
    cwd,
    extraArgs: [
      ...buildSessionSpawnArgs(sessionFile, approvalMode, resumeModel, promptArgs),
      ...mcp.extraArgs,
    ],
    env: mcp.env,
    onExit: ({ stderrTail }) => holder.wrapper?.handleProcessExit(stderrTail),
  });
  const created = new AgentSessionWrapper(proc, cwd, recordedCwd);
  created.mcpOverlay = mcp.overlay;
  recordSpawnProvenance(created, approvalMode, modeEnv);
  holder.wrapper = created;
  created.start();
  try {
    await created.waitUntilReady();
  } catch (error) {
    await created.destroyAndWait();
    throw error;
  }

  const realSessionId = created.sessionId;
  // The operator's "approve all" belongs to this chat, and every respawn must
  // resume it before the first tool call can ask again.
  created.autoApproveAll = await loadSessionApproveAll(realSessionId);
  // The claim follows the id omp REPORTED, whatever file the caller resumed and
  // even for a brand-new session: another instance resolves the session by the
  // id in the file header, and the placeholder Kabmo asked with would never be
  // looked up there.
  acquireSessionLease(realSessionId);
  registerSpawnedSession(registry, created, sessionId, realSessionId);
  claimHarness(created, 'omp-rpc');
  // The Stats panel's per-pid lease used to read omp's own `<id>.lock`; 19.5.0
  // stopped writing one unless its daemon runs. Kabmo writes the same fact for
  // an RPC child through the channel it already owns (`harness-sessions/`), so
  // a live session is never drawn as idle prewarm capacity.
  if (created.pid) {
    noteHarnessLease({ pid: created.pid, harness: 'omp-rpc', cwd, state: 'session', sessionId: realSessionId });
  }
  // Persist the ownership too, so the sidebar's mark does not depend on the
  // fallback: a row is only `omp` by DEFAULT because nothing wrote the row, and
  // a default is a guess where a record is a fact.
  void saveHarnessSession({
    sessionId: realSessionId,
    harness: 'omp-rpc',
    agentSessionId: '',
    cwd,
  }).catch((cause: unknown) => {
    console.error(`[harness] could not record omp-rpc for session ${realSessionId}:`, cause);
  });
  // A session's cwd may sit outside every registered workspace, and omp
  // resolves project skills from it all the same — so the discovery watcher
  // has to learn this directory. AWAITED, not fired and forgotten: the
  // reconcile attaches its watchers asynchronously, and a caller that wrote a
  // skill the moment the spawn returned would land it in the gap before the
  // watch existed (measured: the write was missed on a fast follow-up and
  // picked up once the attach had settled).
  await syncDiscoveryRootsWatch();
  // A `session:<id>` topic subscribed before this spawn had no child to bind
  // to, so it published nothing and its subscribers hold a `running:false`
  // snapshot. The child exists now: tell the realtime layer to re-snapshot
  // that topic for whoever is watching.
  emitRealtimeSignal('session-attached', realSessionId);
  // A forked resume answers a NEW id, and the client is still subscribed (and
  // still posting) under the id it asked for. Publishing only the real id
  // leaves that subscriber attached to a topic whose `getRpcSession` now
  // resolves — through the alias `registerSpawnedSession` installs — while
  // nothing ever told it to re-snapshot, so a reload-less tab would keep the
  // pre-spawn snapshot.
  if (sessionId !== realSessionId) emitRealtimeSignal('session-attached', sessionId);
  return { session: created, realSessionId };
}
