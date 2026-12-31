import { json } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs, LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { methodNotAllowed } from '@/server/lib/route-adapter';
import { getDb } from '@/server/db.server';
import { markStreamSeen } from '@kabmo-labs/kabmo-session/stream-state';
import { isMockMode } from '@kabmo-labs/kabmo-runtime-flags';
import { clearSessionFileCaches } from '@kabmo-labs/kabmo-omp/session-scan/files';
import { resolveSessionFileOr404 } from '@kabmo-labs/kabmo-omp/session-locator';
import { setSessionTitle } from '@kabmo-labs/kabmo-omp/session-scan/title-slot';
import { renameSessionWithAi } from '@/server/lib/omp/session/rename-with-ai.server';
import { isSinglePathSegment } from '@kabmo-labs/kabmo-paths/path-segment';
import { loadPersistedModes } from '@kabmo-labs/kabmo-omp/session-runtime/modes';
import { liveModeSelection } from '@/server/lib/omp/mode/live-selection';
import { asOmpSession, getLiveSession, getRpcSession, harnessOfSession } from '@/server/lib/omp/rpc/session-registry';
import { knownHarness, loadHarnessSession } from '@kabmo-labs/kabmo-harness/session/session-store.server';
import { noteAgentTitle } from '@kabmo-labs/kabmo-harness/session/session-title.server';
import { HARNESS_IDS } from '@kabmo-labs/kabmo-harness/catalog';
import { loadAcpGoalState } from '@kabmo-labs/kabmo-acp/session-core/acp-goal-state.server';
import { selectValues } from '@kabmo-labs/kabmo-harness/launch/launch';
import type { AcpConfigOption } from '@kabmo-labs/kabmo-acp/protocol/protocol';
import type { SessionModeState } from '@kabmo-labs/kabmo-harness/session-modes';
import { asHarnessSession } from '@kabmo-labs/kabmo-harness/registry';
import { applyHarnessMode } from '@/server/routes/agent/harness-command';
import { emitRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';
import { archiveDependents } from '@kabmo-labs/kabmo-session/lifecycle/lifecycle.server';

/**
 * GET /api/sessions/:sessionId/modes — the plan/goal mode selection.
 *
 * Read from the session's own transcript, because the modes are not a layout
 * preference: they are state the AGENT ran under, and the records are written
 * by the child process as it transitions. That makes this the one source a
 * second tab, a restarted Kabmo and a CLI-driven session all agree on.
 *
 * The transcript is not always there to read. omp writes the JSONL at the first
 * ASSISTANT message, so a new chat is live — and in whatever mode the user just
 * picked — with no file for the first seconds-to-minutes. A live child is
 * therefore asked FIRST: the wrapper mirrors the extension's own mode markers,
 * and its spawn environment carries the selection the child was started with.
 * Answering 404 there told the composer "no session" for a session that is
 * demonstrably running, and reset the toggles the user had just pressed
 * (measured: the file appeared 40 s after the id was adopted).
 *
 * Once the child has SPOKEN the answer comes from it even when a transcript
 * exists: a toggle moves the child and the entry recording it lands a moment
 * later, so the file can still describe the previous state. A child that has
 * reported nothing is described better by the file than by the environment it
 * happened to be spawned with. A session with no live child and no file is a
 * genuine 404, like every other session route.
 *
 * Deliberately NOT relayed to a peer instance when this one holds no child:
 * omp creates the ownership lease together with the session file (measured —
 * both absent after a spawn and both present after the first prompt), so in the
 * window this route exists for there is no lease to resolve an owner from and
 * the relay could never fire.
 */
export async function getSessionModes({ params }: LoaderFunctionArgs) {
  const sessionId = params.sessionId;
  if (!sessionId) return json({ error: 'Missing session id' }, { status: 400 });
  if (!isSinglePathSegment(sessionId)) return json({ error: 'Session not found' }, { status: 404 });

  const live = liveModeSelection(sessionId);
  if (live?.spoken) return json({ sessionId, modes: live.modes });

  // An ACP chat's modes are Kabmo-owned: plan is the agent's own selector while
  // it is live, and the goal record lives in `harness_goal_state`. Neither
  // exists in an omp transcript, so the file branch below never describes it.
  const liveSession = getLiveSession(sessionId);
  const recorded = liveSession ? null : await loadHarnessSession(sessionId);
  const acpHarness = liveSession
    ? harnessOfSession(liveSession)
    : knownHarness(recorded?.harness, HARNESS_IDS);
  const isAcp = Boolean(acpHarness && acpHarness !== 'omp-rpc');
  let acpModes: Record<string, unknown> | null = null;
  if (isAcp) {
    const state = await loadAcpGoalState(sessionId);
    let plan = state.plan;
    if (liveSession?.isAlive()) {
      const applied = await applyHarnessMode(asHarnessSession(liveSession), { scope: 'plan', action: 'state' });
      if (applied.ok) plan = (applied.data as { enabled?: unknown } | null)?.enabled === true;
    }
    const active = state.record?.status === 'active';
    // The agent's own mode ladder, so the composer can offer all of it. `omp-acp`
    // is excluded: its selector is just default/plan, which the dedicated Plan
    // toggle (with the goal exclusion) already expresses.
    let mode: SessionModeState | null = null;
    if (liveSession?.isAlive() && acpHarness !== 'omp-acp') {
      const snapshot = await liveSession.send({ type: 'get_state' }).catch(() => null) as
        | { configOptions?: AcpConfigOption[] }
        | null;
      const selector = Array.isArray(snapshot?.configOptions)
        ? snapshot.configOptions.find((option) => option.category === 'mode')
        : undefined;
      if (selector && typeof selector.currentValue === 'string') {
        mode = { currentValue: selector.currentValue, values: selectValues(selector) };
      }
    }
    acpModes = {
      plan,
      goal: active,
      goalLive: active,
      goalRecord: state.record,
      goalContinuation: state.continuation,
      ...(mode ? { mode } : {}),
    };
  }

  const resolved = await resolveSessionFileOr404(sessionId);
  if ('response' in resolved) {
    // A live child with no transcript yet: it is the only thing that can
    // describe this session, and "not found" would be a lie about a process
    // that is running.
    if (live) return json({ sessionId, modes: live.modes });
    if (acpModes) return json({ sessionId, modes: acpModes });
    return resolved.response;
  }
  if (acpModes) return json({ sessionId, modes: acpModes });
  return json({ sessionId, modes: live?.modes ?? (await loadPersistedModes(resolved.filePath)) });
}

/**
 * POST /api/sessions/:sessionId/archive — toggle archive state for a session.
 *
 * Archive state is stored in the `archived_sessions` table keyed by the
 * session id (numeric SQLite id in mock mode, omp session UUID string in
 * real mode). The session row itself is never touched, so un-archiving is
 * always possible and no data is lost.
 */
export async function archiveSession({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return methodNotAllowed({ request, params });
  }

  const db = await getDb();
  const sessionId = params.sessionId;
  if (!sessionId) {
    return json({ error: 'Missing session id' }, { status: 400 });
  }

  const formData = await request.formData();
  const archived = formData.get('archived') === 'true';

  if (archived) {
    await db.run(
      'INSERT OR IGNORE INTO archived_sessions (session_id) VALUES (?)',
      [sessionId],
    );
    // An owner takes its tree with it: sidebar children and cleanup dependents
    // are archived and stopped; unarchiving this row does not bring them back.
    await archiveDependents(sessionId);
  } else {
    await db.run('DELETE FROM archived_sessions WHERE session_id = ?', [sessionId]);
  }

  // Archiving moves the session between the sidebar's archive view and its
  // normal list, so the structure changed.
  emitRealtimeSignal('sidebar-structure');
  return json({ success: true, sessionId, archived });
}

/**
 * POST /api/sessions/:sessionId/pin — toggle whether a session leads its
 * folder's list.
 *
 * The row itself is never touched: this is an order preference, keyed by the
 * session id in `pinned_sessions` (numeric in mock mode, omp UUID in real
 * mode). Persisting it here is what makes the pin survive a reload, a closed
 * tab and a second Kabmo instance — a client-side flag would not.
 */
export async function pinSession({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return methodNotAllowed({ request, params });
  }

  const db = await getDb();
  const sessionId = params.sessionId;
  if (!sessionId) {
    return json({ error: 'Missing session id' }, { status: 400 });
  }
  // A pending `new-…` chat has no row on any future scan; pinning the
  // placeholder id would store a preference that can never apply.
  if (sessionId.startsWith('new-')) {
    return json({ error: 'This chat has not been created yet.', code: 'session_pending' }, { status: 400 });
  }

  const formData = await request.formData();
  const pinned = formData.get('pinned') === 'true';

  if (pinned) {
    await db.run('INSERT OR IGNORE INTO pinned_sessions (session_id) VALUES (?)', [sessionId]);
  } else {
    await db.run('DELETE FROM pinned_sessions WHERE session_id = ?', [sessionId]);
  }

  // The row moved inside its folder, so the structure the sidebar renders
  // changed.
  emitRealtimeSignal('sidebar-structure');
  return json({ success: true, sessionId, pinned });
}

const MAX_SESSION_NAME_LENGTH = 200;

/**
 * POST /api/sessions/:sessionId/rename — persist a new display name.
 *
 * Real mode: a live omp process owns its session file, so the rename is
 * forwarded over RPC when one is running (and falls back to the on-disk
 * 256-byte title slot when it is not). Mock mode: the title lives in the
 * SQLite `sessions` row (sidebar) and `chat_sessions` row (chat header).
 */
export async function renameSession({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return methodNotAllowed({ request, params });
  }

  const sessionId = params.sessionId;
  if (!sessionId) {
    return json({ error: 'Missing session id' }, { status: 400 });
  }

  try {
    const formData = await request.formData();
    const name = String(formData.get('name') ?? '').trim();

    if (!name) {
      return json(
        { error: 'Session name cannot be empty', code: 'session_name_required' },
        { status: 400 },
      );
    }
    if (name.length > MAX_SESSION_NAME_LENGTH) {
      return json(
        { error: 'Session name is too long', code: 'session_name_too_long' },
        { status: 400 },
      );
    }

    if (isMockMode()) {
      const db = await getDb();
      const result = await db.run('UPDATE sessions SET title = ? WHERE id = ?', [name, sessionId]);
      await db.run(
        'UPDATE chat_sessions SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE session_id = ?',
        [name, sessionId],
      );
      if (!result.changes) {
        return json({ error: 'Session not found' }, { status: 404 });
      }
      emitRealtimeSignal('sidebar-structure');
      return json({ success: true, sessionId, name });
    }

    // A running omp process owns its session file; let omp's own writer win so
    // the in-memory title cannot clobber ours on the next flush.
    const rpc = getRpcSession(sessionId);
    if (rpc?.isAlive()) {
      try {
        await rpc.send({ type: 'set_session_name', name });
        emitRealtimeSignal('sidebar-structure');
        return json({ success: true, sessionId, name });
      } catch {
        // Fall through to the on-disk title slot below.
      }
    }

    // A live ACP agent that advertises `session/set_title` (omp 19.9.1) owns
    // the title in its own store; a harness without the verb keeps the file or
    // record paths below instead of being told it renamed.
    const live = getLiveSession(sessionId);
    const harnessLive = live?.isAlive() && !asOmpSession(live) ? asHarnessSession(live) : undefined;
    if (harnessLive?.capabilities?.titleSession) {
      await harnessLive.send({ type: 'set_session_name', name });
      await noteAgentTitle(sessionId, name);
      return json({ success: true, sessionId, name });
    }

    const resolved = await resolveSessionFileOr404(sessionId);
    if ('response' in resolved) {
      // A recorded ACP chat has no JSONL: `harness_sessions` IS the row the
      // sidebar draws, so the rename lands there. An omp-rpc row with no file
      // is genuinely missing.
      const record = await loadHarnessSession(sessionId);
      if (record && record.harness !== 'omp-rpc') {
        await noteAgentTitle(sessionId, name);
        return json({ success: true, sessionId, name });
      }
      return resolved.response;
    }
    const { filePath } = resolved;

    await setSessionTitle(filePath, name, 'user');
    // The mtime-keyed scan cache cannot see an in-place 256-byte slot write.
    clearSessionFileCaches();
    emitRealtimeSignal('sidebar-structure');
    return json({ success: true, sessionId, name });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 },
    );
  }
}

/**
 * POST /api/sessions/:sessionId/rename-with-ai — let omp name the session from
 * its own transcript ("Rename with AI" in the session row's menu).
 *
 * Unlike the automatic titling Kabmo already does, this is an explicit
 * request, so it renames a session that already has a name.
 */
export async function renameWithAi({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return methodNotAllowed({ request, params });
  }

  const sessionId = params.sessionId;
  if (!sessionId) return json({ error: 'Missing session id' }, { status: 400 });
  // A pending `new-…` chat has no transcript anywhere, and omp has nothing to
  // derive a title from. The menu omits the item; this is the backstop.
  if (sessionId.startsWith('new-')) {
    return json({ error: 'This chat has not been created yet.', code: 'session_pending' }, { status: 400 });
  }
  if (!isSinglePathSegment(sessionId)) {
    return json({ error: 'Invalid session id' }, { status: 400 });
  }

  const result = await renameSessionWithAi(sessionId);
  if (!result.ok) return json({ error: result.error }, { status: result.status });

  // The rename is a fixed-width in-place slot write, which the scan cache's
  // mtime key cannot see — the same reason the auto-title path clears it.
  return json({ success: true, sessionId, name: result.title });
}

/**
 * POST /api/sessions/:sessionId/stream-seen — acknowledge the session's
 * one-shot stream badge (`finish` / `abort`). Called when the
 * session is opened; deletes the terminal row so the check shows exactly
 * once. A `stream` row (live run) is never deleted — a client acking from a
 * stale status map must not kill the spinner of a running session.
 */
export async function markSeen({ params }: ActionFunctionArgs) {
  const sessionId = params.sessionId;
  if (!sessionId) {
    return json({ error: 'Missing session id' }, { status: 400 });
  }
  const deleted = await markStreamSeen(sessionId);
  return json({ success: true, sessionId, deleted });
}
