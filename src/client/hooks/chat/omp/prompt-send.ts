/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Prompt delivery for the live omp bridge: warm the session up, attach the
 * event stream, POST the prompt.
 *
 * The run's `stream` row is written SERVER-side at dispatch
 * (`rpc/session-commands.ts`), and the sidebar and the generating indicator
 * both read it from there. Nothing is armed here: a client-owned mark was a
 * second answer to "is a run in flight", and one whose release depended on the
 * client naming the same session id it armed — which is how a spinner outlived
 * the run it belonged to. Extracted from useOmpAgent so that hook stays under
 * the repo's per-file size ceiling.
 */

import { useCallback } from 'preact/hooks';
import type { Dispatch, SetStateAction } from 'preact/compat';
import { setSessionTitleHint } from '@/client/hooks/chat/omp/sidebar-overlay';
import { redirectToOwningInstance, type SessionOwnerConflict } from '@/client/hooks/chat/omp/owner-redirect';
import type { AgentImage, OmpAgentState, PromptDispatchResult, SpawnOptions, SpawnPromptResult } from '@/shared/types';
import type { ApprovalMode } from '@kabmo-labs/kabmo-omp/access-mode';

export interface OmpPromptSenderDeps {
  /** Live session id the prompt targets; the caller mirrors its prop into it. */
  sessionIdRef: { current: string | null };
  /** Attach the event stream to a spawned session. */
  connect: (sessionId: string) => void;
  setState: Dispatch<SetStateAction<OmpAgentState>>;
}

export interface OmpPromptSender {
  sendPrompt: (
    message: string,
    images?: AgentImage[],
    options?: { accessMode?: ApprovalMode },
    sessionId?: string,
  ) => Promise<PromptDispatchResult>;
  sendNewPrompt: (
    message: string,
    cwd: string,
    images?: AgentImage[],
    composerOptions?: SpawnOptions,
    /**
     * Runs once the session exists and its stream is attached, BEFORE the
     * prompt is dispatched. The armed goal is started here: the record must
     * exist before the turn it belongs to starts, and this is the only moment
     * that is both after the id exists and before the prompt.
     *
     * Resolves TRUE when it CONSUMED the prompt — an armed interview renders
     * its own opening turn with the operator's words folded in, so dispatching
     * the raw message after it would be a second turn asking the same thing.
     */
    beforePrompt?: (sessionId: string) => Promise<boolean>,
  ) => Promise<SpawnPromptResult>;
}

export function useOmpPromptSender(deps: OmpPromptSenderDeps): OmpPromptSender {
  const { sessionIdRef, connect, setState } = deps;

  /** Send a prompt to the omp session via the RPC bridge. */
  const sendPrompt = useCallback(async (
    message: string,
    images?: AgentImage[],
    options?: { accessMode?: ApprovalMode },
    targetSessionId?: string,
  ) => {
    const sid = targetSessionId ?? sessionIdRef.current;
    if (!sid) return { ok: false, busy: false, error: 'No session' };
    /** The screen may have moved to another chat while the send was assembling
     *  its prompt. Delivery still belongs to `sid`; the generating UI and the
     *  stream attachment belong only to the chat on screen. */
    const isTargetOnScreen = () => sessionIdRef.current === sid;
    if (isTargetOnScreen()) setState((prev) => ({ ...prev, isGenerating: true, error: null }));
    try {
      // Mirror omp-web handleSend: warm the session process up with get_state
      // (spawns it on first use), then attach the event stream before sending
      // the prompt so no agent events are missed.
      const warmup = await fetch(`/api/agent/${encodeURIComponent(sid)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // The mode rides the warmup too: this is the request that lazily spawns
        // an idle session, and omp only accepts --approval-mode at spawn time.
        body: JSON.stringify({
          type: 'get_state',
          ...(options?.accessMode ? { accessMode: options.accessMode } : {}),
        }),
      });
      if (warmup.ok && isTargetOnScreen()) {
        const warmupBody = (await warmup.json().catch(() => null)) as { data?: { paused?: boolean } } | null;
        connect(sid);
        if (typeof warmupBody?.data?.paused === 'boolean') {
          const paused = warmupBody.data.paused;
          setState((prev) => (prev.paused === paused ? prev : { ...prev, paused }));
        }
      }

      const res = await fetch(`/api/agent/${encodeURIComponent(sid)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'prompt',
          message,
          ...(images?.length ? { images } : {}),
          ...(options?.accessMode ? { accessMode: options.accessMode } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string; code?: string } & SessionOwnerConflict;
      if (!res.ok || body.error) {
        // Another Kabmo instance owns this session: send the tab there
        // instead of starting a second writer (which omp would fork) — but only
        // while that session is still the one on screen. A redirect after the
        // operator moved to another chat would yank them out of it.
        if (isTargetOnScreen() && redirectToOwningInstance(body, sid)) {
          return { ok: false, busy: false, error: 'Session is owned by another instance' };
        }
        if (isTargetOnScreen()) {
          setState((prev) => ({ ...prev, isGenerating: false, error: body.error ?? `HTTP ${res.status}` }));
        }
        // `agent_busy`: omp REFUSED the prompt because a turn is still
        // streaming. Nothing was delivered, so the caller may queue it. Every
        // other failure (a timed-out ack, a transport error) may already have
        // been accepted and must never be resent automatically.
        return { ok: false, busy: body.code === 'agent_busy', error: body.error ?? `HTTP ${res.status}` };
      }
      return { ok: true, busy: false };
    } catch (e) {
      if (isTargetOnScreen()) {
        setState((prev) => ({ ...prev, isGenerating: false, error: e instanceof Error ? e.message : String(e) }));
      }
      return { ok: false, busy: false, error: e instanceof Error ? e.message : String(e) };
    }
  }, [connect, sessionIdRef, setState]);

  /** Spawn a brand-new omp session and send the first prompt: ensure_session
   *  first (returns omp's real session id), attach the event stream, then send
   *  the prompt through the existing session route so no agent events are
   *  missed. Model/thinking picks ride the ensure_session body so omp applies
   *  them BEFORE the first prompt (and their JSONL change entries are written
   *  up front, not after the run starts). Returns the adopted session, or the
   *  server's refusal reason — the caller must report it, never simulate one. */
  const sendNewPrompt = useCallback(async (
    message: string,
    cwd: string,
    images?: AgentImage[],
    composerOptions?: SpawnOptions,
    beforePrompt?: (sessionId: string) => Promise<boolean>,
  ): Promise<SpawnPromptResult> => {
    setState((prev) => ({ ...prev, isGenerating: true, error: null }));
    // The real id does not exist until `ensure_session` answers, so the mark
    // can only be armed past that point — the spawn itself is covered by the
    // pending view, and nothing on the sidebar can name the session yet.
    let sid: string | null = null;
    try {
      const created = await fetch('/api/agent/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'ensure_session',
          cwd,
          ...(composerOptions?.model ? composerOptions.model : {}),
          ...(composerOptions?.thinkingLevel ? { thinkingLevel: composerOptions.thinkingLevel } : {}),
          ...(composerOptions?.accessMode ? { accessMode: composerOptions.accessMode } : {}),
          // Plan/goal picks from the pending view. Omitted when the user made
          // none, so a spawn with no selection behaves exactly as before.
          ...(composerOptions?.modes ? { modes: composerOptions.modes } : {}),
          // The ACP ladder pick from the same view — the agent's own vocabulary,
          // applied by the route as a config write after `session/new`.
          ...(composerOptions?.sessionMode ? { sessionMode: composerOptions.sessionMode } : {}),
          ...(composerOptions?.harness ? { harness: composerOptions.harness } : {}),
        }),
      });
      const createdBody = (await created.json().catch(() => ({}))) as {
        success?: boolean;
        sessionId?: string;
        model?: { provider: string; modelId: string } | null;
        harness?: string;
        error?: string;
        code?: string;
      };
      if (!created.ok || !createdBody.sessionId) {
        const error = createdBody.error ?? `HTTP ${created.status}`;
        setState((prev) => ({ ...prev, isGenerating: false, error }));
        // The CODE travels: `mock_mode` is a "there is nothing to spawn here",
        // which the caller answers with the simulated stream rather than an
        // error the operator cannot act on.
        return { ok: false, error, ...(createdBody.code ? { code: createdBody.code } : {}) };
      }
      sid = createdBody.sessionId;
      connect(sid);
      // Name the sidebar's placeholder row with what the user actually sent:
      // omp's own title is ~17s away (it writes the session file only at the
      // first assistant message), so until then the row would read
      // `New Session - <clock>`. A hint only — the real row supersedes it.
      setSessionTitleHint(sid, message);
      // The goal (when one is armed) is STARTED HERE — after the id exists,
      // before the prompt — so the prompt below is its first turn. Awaiting it
      // is what makes the order a fact rather than a race. An armed interview
      // answers true: it already opened the turn, so this prompt is not sent.
      if (beforePrompt && await beforePrompt(sid)) {
        return {
          ok: true,
          session: { sessionId: sid, model: createdBody.model ?? null, ...(createdBody.harness ? { harness: createdBody.harness } : {}) },
        };
      }
      const res = await fetch(`/api/agent/${encodeURIComponent(sid)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'prompt',
          message,
          ...(images?.length ? { images } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      if (!res.ok || body.error) {
        const error = body.error ?? `HTTP ${res.status}`;
        setState((prev) => ({ ...prev, isGenerating: false, error }));
        return { ok: false, error };
      }
      return {
        ok: true,
        session: { sessionId: sid, model: createdBody.model ?? null, ...(createdBody.harness ? { harness: createdBody.harness } : {}) },
      };
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      setState((prev) => ({ ...prev, isGenerating: false, error }));
      return { ok: false, error };
    }
  }, [connect, setState]);

  return { sendPrompt, sendNewPrompt };
}
