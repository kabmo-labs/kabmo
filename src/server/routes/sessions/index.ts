import { actionBindings, bindingsFor, type HandlerBinding } from '@/server/lib/route-adapter';
import * as sessionsList from '@/server/routes/sessions/list';
import * as sessionsFolder from '@/server/routes/sessions/folder';
import * as sessionsQueue from '@/server/routes/sessions/queue';
import {
  archiveSession,
  getSessionModes,
  markSeen,
  renameSession,
  renameWithAi,
  pinSession,
} from '@/server/routes/sessions/session';
import { getSessionState, putSessionState } from '@/server/routes/sessions/state';
import { listSubagents, readSubagentTranscript } from '@/server/routes/sessions/subagents';
import { cancelSubagent, steerSubagent } from '@/server/routes/sessions/subagent-control';
import { deleteSession } from '@/server/routes/sessions/delete';
import { batchDeleteSessions } from '@/server/routes/sessions/batch-delete';
import { batchArchiveSessions } from '@/server/routes/sessions/batch-archive';
import { spawnSession } from '@/server/routes/sessions/spawn';
import { getSessionRelations, updateSessionParent } from '@/server/routes/sessions/relations';
import { forkSessionRoute } from '@/server/routes/sessions/fork';
import { getSessionAnswer } from '@/server/routes/sessions/answer';
import { serveSessionImage } from '@/server/routes/sessions/local-image';
import { exportSessionMarkdown } from '@/server/routes/sessions/export';
import { exportSessionHtml } from '@/server/routes/sessions/export-html';
import { getSessionTree } from '@/server/routes/sessions/tree';
import { dumpSession } from '@/server/routes/sessions/dump';
import { getSlowMode } from '@/server/routes/sessions/slow-mode';
import { getSessionMcp, probeSessionMcp, setSessionMcp } from '@/server/routes/sessions/mcp';
import { getSessionChangeDiff, getSessionChanges, getSessionChangeStats } from '@/server/routes/sessions/changes';
import {
  getLastOpenedSession,
  markSessionOpened,
} from '@/server/routes/sessions/last-opened';
import { predictWord, predictWordFeedback } from '@/server/routes/sessions/predict-word';
import { restoreBindings } from '@/server/routes/sessions/restore';

export const sessionsBindings: HandlerBinding[] = [
  ...bindingsFor(sessionsList, '/api/sessions/list'),
  // Static before the `:sessionId` routes, for the same reason batch-delete is:
  // a parameter route winning the match answers 405.
  { method: 'POST', path: '/api/sessions/spawn', handler: spawnSession },
  // Registered BEFORE the `:sessionId` routes: the segment is static, and the
  // batch route is POST while `:sessionId` answers DELETE, so an id route
  // winning the match would turn every batch into a 405.
  { method: 'POST', path: '/api/sessions/batch-delete', handler: batchDeleteSessions },
  // The archive batch is static too, and must be registered before the
  // `:sessionId` routes for the same reason as batch-delete.
  { method: 'POST', path: '/api/sessions/batch-archive', handler: batchArchiveSessions },
  // The static segment must be registered BEFORE the `:sessionId` folder
  // loader: Elysia matches in registration order, and a parameter route winning
  // would answer this path as a session named "last-opened".
  { method: 'GET', path: '/api/sessions/last-opened', handler: getLastOpenedSession },
  ...bindingsFor(sessionsFolder, '/api/sessions/:sessionId'),
  // The tree around one session. Both are static suffixes under the same
  // `:sessionId` position, whose name must stay `sessionId` — Elysia requires
  // one parameter name per position across every `/api/sessions/*` route.
  { method: 'GET', path: '/api/sessions/:sessionId/relations', handler: getSessionRelations },
  { method: 'POST', path: '/api/sessions/:sessionId/parent', handler: updateSessionParent },
  { method: 'POST', path: '/api/sessions/:sessionId/fork', handler: forkSessionRoute },
  { method: 'GET', path: '/api/sessions/:sessionId/answer', handler: getSessionAnswer },
  // An image an agent wrote into its answer as a local path. Session-scoped,
  // so the only files it can read are that session's cwd and its own harness
  // artifact directory.
  { method: 'GET', path: '/api/sessions/:sessionId/local-image', handler: serveSessionImage },
  // The transcript as a Markdown download. A real response, not a Blob: a
  // native shell's download path only sees an HTTP URL.
  { method: 'GET', path: '/api/sessions/:sessionId/export', handler: exportSessionMarkdown },
  { method: 'GET', path: '/api/sessions/:sessionId/export/html', handler: exportSessionHtml },
  { method: 'GET', path: '/api/sessions/:sessionId/tree', handler: getSessionTree },
  { method: 'GET', path: '/api/sessions/:sessionId/dump', handler: dumpSession },
  { method: 'GET', path: '/api/sessions/:sessionId/slow-mode', handler: getSlowMode },
  // The agent's own change journal: the per-run file list and one file's net
  // diff. Static suffixes under the same `:sessionId` position, so the
  // parameter name must stay `sessionId`.
  { method: 'GET', path: '/api/sessions/:sessionId/changes', handler: getSessionChanges },
  { method: 'GET', path: '/api/sessions/:sessionId/changes/diff', handler: getSessionChangeDiff },
  { method: 'GET', path: '/api/sessions/:sessionId/changes/stats', handler: getSessionChangeStats },
  ...restoreBindings,
  // The MCP list this session has, and the per-session switch. A static suffix
  // under the same `:sessionId` position, so the parameter name must stay
  // `sessionId` (Elysia requires one name per position).
  { method: 'GET', path: '/api/sessions/:sessionId/mcp', handler: getSessionMcp },
  { method: 'POST', path: '/api/sessions/:sessionId/mcp', handler: setSessionMcp },
  { method: 'POST', path: '/api/sessions/:sessionId/mcp/probe', handler: probeSessionMcp },
  // DELETE-only on the same path the folder loader answers GET on: mounting it
  // through `actionBindings` would register a 405 GET fallback that Elysia
  // applies after the loader, replacing the workspace listing with it.
  { method: 'DELETE', path: '/api/sessions/:sessionId', handler: deleteSession },
  ...actionBindings(archiveSession, '/api/sessions/:sessionId/archive'),
  ...actionBindings(pinSession, '/api/sessions/:sessionId/pin'),
  // Per-item queue routes. `actionBindings` mounts ALL four mutating verbs on
  // one path, and Elysia lets a later registration override an earlier one —
  // mounting reorder on the same `/queue` path that way would clobber the
  // add/GET bindings with its 405 GET fallback. Only reorder gets an explicit
  // PUT-only binding; add carries the shared GET loader.
  ...actionBindings(sessionsQueue.addQueueItem, '/api/sessions/:sessionId/queue', sessionsQueue.getQueue),
  ...actionBindings(sessionsQueue.editQueueItem, '/api/sessions/:sessionId/queue/:itemId'),
  { method: 'PUT', path: '/api/sessions/:sessionId/queue', handler: sessionsQueue.reorderQueueItems },
  { method: 'DELETE', path: '/api/sessions/:sessionId/queue/:itemId', handler: sessionsQueue.removeQueueItem },
  ...actionBindings(sessionsQueue.nudgeQueueDelivery, '/api/sessions/:sessionId/queue/deliver'),
  ...actionBindings(renameSession, '/api/sessions/:sessionId/rename'),
  ...actionBindings(renameWithAi, '/api/sessions/:sessionId/rename-with-ai'),
  // Composer ghost text. Both are POST-only side channels to the live omp
  // child; a GET on the path is the route shape's 405, not a session read.
  { method: 'POST', path: '/api/sessions/:sessionId/predict-word', handler: predictWord },
  { method: 'POST', path: '/api/sessions/:sessionId/predict-word/feedback', handler: predictWordFeedback },
  ...actionBindings(putSessionState, '/api/sessions/:sessionId/state', getSessionState),
  // What a native shell restores on its next launch. POST-only: the write is a
  // side effect of opening, and a GET on the path is the ported route shape's
  // 405 rather than a 404 that hides its existence.
  ...bindingsFor({ action: markSessionOpened }, '/api/sessions/:sessionId/opened', {
    mutating: ['POST'],
  }),
  { method: 'GET', path: '/api/sessions/:sessionId/modes', handler: getSessionModes },
  ...actionBindings(markSeen, '/api/sessions/:sessionId/stream-seen'),
  { method: 'GET', path: '/api/sessions/:sessionId/subagents', handler: listSubagents },
  { method: 'GET', path: '/api/sessions/:sessionId/subagents/:subagentId', handler: readSubagentTranscript },
  // Per-subagent control. POST-only: they act on the session's live child, and
  // a wrong verb must not fall through to the roster loader above.
  { method: 'POST', path: '/api/sessions/:sessionId/subagents/:subagentId/cancel', handler: cancelSubagent },
  { method: 'POST', path: '/api/sessions/:sessionId/subagents/:subagentId/steer', handler: steerSubagent },
];
