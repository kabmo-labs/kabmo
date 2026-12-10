/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The client-only signals the chat, the sidebar and the composer hand each
 * other: the text a session row should show until omp's own title lands, a
 * rename, and a Kabmo-mode marker.
 *
 * A module bus rather than window events, for the reason the subagent frames
 * are: the payload is already scoped (a session id, a marker) and the consumers
 * are a known handful of hooks, so advertising the contract to the whole page
 * only made it harder to find who listened. Nothing here crosses the network —
 * the server's own state travels on the realtime topics.
 *
 * There is deliberately NO signal for a session's run state. The `stream` row
 * in `session_stream_state` is the single source of a run in flight (it rides
 * the `sidebar:status` topic), so a client-side mark could only ever ADD a
 * second answer — and one the client owns the lifecycle of, which is what left
 * a spinner turning after the run had ended.
 */

export type ClientSignalName =
  /** Seed a session row's title from the text the user just sent. */
  | 'session-title-hint'
  /** A session was renamed (this tab), so the navbar follows without a refetch. */
  | 'session-renamed'
  /** A Kabmo-mode notice marker parsed out of a frame. */
  | 'kabmo-mode'
  /** The agent changed its own config/mode; the composer re-reads `/modes`. */
  | 'session-modes-changed'
  /** A context reset or handoff changed the branch's visible transcript. */
  | 'session-context-changed'
  /** Ctrl+R in the composer: open the searchable prompt history. */
  | 'prompt-history-open'
  /** A Kabmo-owned slash command asked for the tree or a link opener. */
  | 'session-tree-open'
  | 'open-last-link'
  | 'copy-picker-open'
  | 'transcript-find-open'
  | 'agent-hub-open'
  | 'annotate-open';

/** One signal's payload, keyed by the signal that carries it. */
export interface ClientSignalPayloads {
  'session-title-hint': { sessionId: string; title: string };
  'session-renamed': { sessionId: string; title: string };
  'kabmo-mode': { sessionId?: string; marker?: unknown };
  'session-modes-changed': { sessionId: string };
  'session-context-changed': { sessionId: string; reason: 'clear' | 'handoff' };
  'prompt-history-open': { sessionId: string };
  'session-tree-open': { sessionId: string };
  'open-last-link': { sessionId: string };
  'copy-picker-open': { sessionId: string };
  'transcript-find-open': { sessionId: string };
  'agent-hub-open': { sessionId: string };
  'annotate-open': { sessionId: string };
}

type Listener<N extends ClientSignalName> = (payload: ClientSignalPayloads[N]) => void;

const listeners: { [N in ClientSignalName]: Set<Listener<N>> } = {
  'session-title-hint': new Set(),
  'session-renamed': new Set(),
  'kabmo-mode': new Set(),
  'session-modes-changed': new Set(),
  'session-context-changed': new Set(),
  'prompt-history-open': new Set(),
  'session-tree-open': new Set(),
  'open-last-link': new Set(),
  'copy-picker-open': new Set(),
  'transcript-find-open': new Set(),
  'agent-hub-open': new Set(),
  'annotate-open': new Set(),
};

/** Subscribe to one signal. Returns the unsubscribe. */
export function subscribeClientSignal<N extends ClientSignalName>(
  name: N,
  listener: Listener<N>,
): () => void {
  listeners[name].add(listener);
  return () => listeners[name].delete(listener);
}

/**
 * Publish one signal. A throwing listener never stops the others: this sits on
 * the send path and on the frame fold, so it must not be able to break the
 * action it reports on.
 */
export function publishClientSignal<N extends ClientSignalName>(
  name: N,
  payload: ClientSignalPayloads[N],
): void {
  for (const listener of [...listeners[name]]) {
    try {
      (listener as Listener<N>)(payload);
    } catch {
      // Deliberately swallowed: see the module doc.
    }
  }
}
