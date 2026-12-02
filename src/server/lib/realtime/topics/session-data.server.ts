/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The per-session DATA topics: todos, plan, telemetry and the follow-up queue.
 *
 * Each is a read-only projection the server can produce from disk or the
 * database, so their snapshots are plain resolver calls and their deltas are
 * published by whoever changes the underlying data. None of them spawns an omp
 * child (see the plan's server-side invariants).
 */

import {
  sessionPlanTopic,
  sessionQueueTopic,
  sessionTelemetryTopic,
  sessionTodosTopic,
} from '@/shared/lib/realtime/protocol';
import { type TopicDescriptor } from '@/server/lib/realtime/hub.server';
import { readSessionTodos } from '@/server/lib/omp/session/todos';
import { readSessionPlans } from '@/server/lib/omp/session/plans';
import { mockSessionTodos, mockSessionPlans } from '@/server/lib/omp/session/data-mock';
import { listQueue } from '@/server/lib/queue/store.server';
import { loadSessionSource } from '@/server/lib/chat/session-store.server';
import { computeRealSessionTelemetry } from '@/server/lib/omp/session/telemetry';
import { getLiveSession, harnessOfSession } from '@/server/lib/omp/rpc/session-registry';
import { loadAcpSessions } from '@kabmo-labs/kabmo-harness/session/session-store.server';
import { acpTelemetryFor } from '@kabmo-labs/kabmo-acp/session-core/acp-telemetry.server';
import { buildAcpTodos } from '@kabmo-labs/kabmo-acp/control/acp-todos.server';
import { buildAcpPlanState } from '@kabmo-labs/kabmo-acp/control/acp-plan';
import { loadAcpPlanSnapshot } from '@kabmo-labs/kabmo-acp/session-core/acp-plan-state.server';
import { isMockMode } from '@kabmo-labs/kabmo-runtime-flags';
import type { SessionTodosPayload } from '@kabmo-labs/kabmo-app-contracts/todo';
import type { SessionPlanPayload } from '@kabmo-labs/kabmo-app-contracts/plan';

/**
 * One session's todo snapshot, as the panel renders it.
 *
 * The payload carries `sessionId` / `generatedAt` / `isMock` as well as the
 * state, because the panel reads the Mock badge off it — a resolver that
 * answered the bare state would leave the badge permanently absent.
 */
function todosDescriptor(sessionId: string): TopicDescriptor {
  return {
    resolve: async (): Promise<SessionTodosPayload> => {
      const isMock = isMockMode();
      const live = isMock ? undefined : getLiveSession(sessionId);
      if (live && harnessOfSession(live) !== 'omp-rpc') {
        const plans = 'plans' in live ? live.plans : undefined;
        const entries = plans && typeof plans === 'object' && 'entries' in plans && Array.isArray(plans.entries)
          ? plans.entries
          : [];
        return {
          sessionId,
          ...buildAcpTodos(entries),
          generatedAt: new Date().toISOString(),
          isMock,
        };
      }
      // A closed ACP chat has no process to read. Its last plan was mirrored
      // under its id; `[]` is a real cleared list. Only `omp-acp` also writes the
      // omp JSONL the reader below can fold, so an absent snapshot falls through
      // for that one harness and answers empty for the others.
      if (!isMock && !live) {
        const acp = (await loadAcpSessions().catch(() => []))
          .find((entry) => entry.sessionId === sessionId);
        if (acp) {
          const snapshot = await loadAcpPlanSnapshot(sessionId);
          if (snapshot) {
            return {
              sessionId,
              ...buildAcpTodos(snapshot.entries),
              generatedAt: new Date().toISOString(),
              isMock,
            };
          }
          if (acp.harness !== 'omp-acp') {
            return {
              sessionId,
              ...buildAcpTodos([]),
              generatedAt: new Date().toISOString(),
              isMock,
            };
          }
        }
      }
      return {
        sessionId,
        ...(isMock ? mockSessionTodos() : await readSessionTodos(sessionId)),
        generatedAt: new Date().toISOString(),
        isMock,
      };
    },
  };
}

/** One session's plan artifacts, plus the chosen plan's body. */
function planDescriptor(sessionId: string): TopicDescriptor {
  return {
    resolve: async (): Promise<SessionPlanPayload> => {
      const isMock = isMockMode();
      const live = isMock ? undefined : getLiveSession(sessionId);
      // ACP's markdown plan is a document, not an artifact directory. omp-acp
      // keeps its omp plan files, so only the other harnesses take this branch.
      if (live) {
        const harness = harnessOfSession(live);
        if (harness !== 'omp-rpc' && harness !== 'omp-acp') {
          const plans = 'plans' in live ? live.plans : undefined;
          const documents = plans && typeof plans === 'object' && 'documents' in plans && Array.isArray(plans.documents)
            ? plans.documents
            : [];
          return {
            sessionId,
            ...buildAcpPlanState(documents),
            generatedAt: new Date().toISOString(),
            isMock,
          };
        }
      }
      if (!isMock && !live) {
        const acp = (await loadAcpSessions().catch(() => []))
          .find((entry) => entry.sessionId === sessionId);
        if (acp && acp.harness !== 'omp-acp') {
          const snapshot = await loadAcpPlanSnapshot(sessionId);
          return {
            sessionId,
            ...buildAcpPlanState(snapshot?.documents ?? []),
            generatedAt: new Date().toISOString(),
            isMock,
          };
        }
      }
      return {
        sessionId,
        ...(isMock ? mockSessionPlans() : await readSessionPlans(sessionId)),
        generatedAt: new Date().toISOString(),
        isMock,
      };
    },
  };
}

/** One session's follow-up queue, in delivery order. */
function queueDescriptor(sessionId: string): TopicDescriptor {
  return { resolve: () => listQueue(sessionId) };
}

/**
 * One session's context telemetry.
 *
 * The panel's summary only — raw message items stay behind their own paged
 * request, so this payload stays light even for a very long session.
 */
function telemetryDescriptor(sessionId: string): TopicDescriptor {
  return {
    resolve: async () => {
      if (isMockMode()) return null;
      // A live ACP session reports usage itself; there is no transcript to
      // compute from, and returning null left the ring and the Context panel
      // saying "not started" over a running chat. The same resolver answers
      // the HTTP fallback, so the two paths cannot disagree.
      const row = (await loadAcpSessions().catch(() => [])).find((entry) => entry.sessionId === sessionId);
      const acp = await acpTelemetryFor(sessionId, row?.title);
      if (acp) return acp;
      const source = await loadSessionSource(sessionId);
      // The real computation reads the session's JSONL; the in-memory source
      // has no file to point at, so those sessions answer nothing here and the
      // panel's own HTTP read covers them.
      if (source?.kind !== 'jsonl') return null;
      return computeRealSessionTelemetry(source.filePath, sessionId);
    },
  };
}

export const SESSION_DATA_TOPICS: Record<string, (sessionId: string) => TopicDescriptor> = {
  [sessionTodosTopic('')]: todosDescriptor,
  [sessionPlanTopic('')]: planDescriptor,
  [sessionTelemetryTopic('')]: telemetryDescriptor,
  [sessionQueueTopic('')]: queueDescriptor,
};
