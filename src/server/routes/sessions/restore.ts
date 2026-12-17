/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * POST /api/sessions/:sessionId/changes/restore
 *
 * Restore a file or a run window from the session's change journal.
 * Body:
 *   {
 *     runId?, from?, to?, path?,
 *     direction?: 'before' | 'after',      // default 'before'
 *     mode: 'dry-run' | 'apply',
 *     planDigest?: string,                  // required for apply
 *     conflictPolicy?: 'refuse' | 'overwrite' | 'skip' | 'backup',
 *     choices?: Record<path, 'overwrite' | 'skip' | 'backup'>,
 *     allowIncomplete?: boolean,
 *     confirmBusy?: boolean,
 *     backupSuffix?: string
 *   }
 *
 * Dry-run returns the ordered plan (writes/deletes/mkdirs/conflicts/skips) and
 * a `planDigest`; apply requires that digest and refuses with 409 when the
 * workspace or journal changed since the preview. Missing blobs, symlinks and
 * paths outside the session workspace are refusals, never best-effort writes.
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs } from '@kabmo-labs/kabmo-http';
import { isRecord } from '@kabmo-labs/kabmo-guards';
import { isSinglePathSegment } from '@kabmo-labs/kabmo-paths/path-segment';
import { actionBindings, methodNotAllowed, type HandlerBinding } from '@/server/lib/route-adapter';
import {
  applySessionRestore,
  prepareSessionRestore,
  type RestoreFailure,
  type RestoreOptions,
  type RestorePrepared,
  type RestoreApplied,
} from '@/server/lib/changes/restore.server';
import type {
  RestoreAction,
  RestoreConflictChoice,
  RestoreConflictPolicy,
  RestoreDirection,
  RestoreScope,
} from '@/shared/lib/changes/restore-types';

type RestoreMode = 'dry-run' | 'apply';

const CONFLICT_CHOICES: Readonly<Record<string, true>> = { overwrite: true, skip: true, backup: true };
const CONFLICT_POLICIES: Readonly<Record<string, true>> = { refuse: true, overwrite: true, skip: true, backup: true };

/** Serialize an action without the file contents (the preview needs shape, not bytes). */
function publicAction(action: RestoreAction): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...action };
  if (action.kind === 'write') {
    copy.hasPriorContent = action.priorContent !== undefined && action.priorContent !== null;
    delete copy.content;
    delete copy.priorContent;
  } else if (action.kind === 'delete') {
    copy.hasPriorContent = action.priorContent !== undefined && action.priorContent !== null;
    delete copy.priorContent;
  }
  return copy;
}

function planBody(result: RestorePrepared | RestoreApplied): Record<string, unknown> {
  const body: Record<string, unknown> = {
    success: true,
    root: result.root,
    direction: result.plan.direction,
    planDigest: result.planDigest,
    complete: result.plan.complete,
    summary: result.plan.summary,
    actions: result.plan.actions.map(publicAction),
    gaps: result.plan.gaps,
  };
  if ('applied' in result) {
    body.applied = result.applied.map(publicAction);
    if (result.journalNoteAt !== undefined) body.journalNoteAt = result.journalNoteAt;
  }
  return body;
}

function failureBody(result: RestoreFailure): Record<string, unknown> {
  const body: Record<string, unknown> = { error: result.error, code: result.code };
  if (result.root) body.root = result.root;
  if (result.plan) {
    body.direction = result.plan.direction;
    body.complete = result.plan.complete;
    body.summary = result.plan.summary;
    body.actions = result.plan.actions.map(publicAction);
    body.gaps = result.plan.gaps;
  }
  if (result.planDigest) body.planDigest = result.planDigest;
  return body;
}

export async function restoreChangesAction({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST') return methodNotAllowed({ request, params });
  const sessionId = params.sessionId;
  if (!sessionId) return json({ error: 'Missing session id' }, { status: 400 });
  if (!isSinglePathSegment(sessionId)) return json({ error: 'Session not found' }, { status: 404 });

  const body = await request.json().catch(() => null);
  if (!isRecord(body)) return json({ error: 'Invalid JSON body' }, { status: 400 });

  const mode = body.mode;
  if (mode !== 'dry-run' && mode !== 'apply') {
    return json({ error: "mode must be 'dry-run' or 'apply'" }, { status: 400 });
  }
  const direction = body.direction === undefined ? 'before' : body.direction;
  if (direction !== 'before' && direction !== 'after') {
    return json({ error: "direction must be 'before' or 'after'" }, { status: 400 });
  }

  const scope: RestoreScope = {};
  if (body.path !== undefined) {
    if (typeof body.path !== 'string' || body.path.trim() === '') {
      return json({ error: 'path must be a non-empty string' }, { status: 400 });
    }
    scope.path = body.path.trim();
  }
  if (body.runId !== undefined) {
    if (typeof body.runId !== 'string' || body.runId.trim() === '') {
      return json({ error: 'runId must be a non-empty string' }, { status: 400 });
    }
    scope.runId = body.runId.trim();
  }
  for (const key of ['from', 'to'] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return json({ error: `${key} must be a finite epoch-ms number` }, { status: 400 });
    }
    scope[key] = value;
  }
  if (scope.from !== undefined && scope.to !== undefined && scope.to < scope.from) {
    return json({ error: 'to must be at or after from' }, { status: 400 });
  }
  if (scope.path === undefined && scope.runId === undefined && scope.from === undefined && scope.to === undefined) {
    return json({ error: 'Select a file path or a run window (runId or from/to) to restore' }, { status: 400 });
  }

  const options: RestoreOptions = { scope, direction };
  if (body.conflictPolicy !== undefined) {
    if (typeof body.conflictPolicy !== 'string' || CONFLICT_POLICIES[body.conflictPolicy] !== true) {
      return json({ error: 'conflictPolicy must be refuse, overwrite, skip or backup' }, { status: 400 });
    }
    options.conflictPolicy = body.conflictPolicy as RestoreConflictPolicy;
  }
  if (body.choices !== undefined) {
    if (!isRecord(body.choices)) return json({ error: 'choices must be an object' }, { status: 400 });
    const choices: Record<string, RestoreConflictChoice> = {};
    for (const [key, value] of Object.entries(body.choices)) {
      if (typeof value !== 'string' || CONFLICT_CHOICES[value] !== true) {
        return json({ error: 'choices values must be overwrite, skip or backup' }, { status: 400 });
      }
      choices[key] = value as RestoreConflictChoice;
    }
    options.choices = choices;
  }
  if (body.backupSuffix !== undefined) {
    if (typeof body.backupSuffix !== 'string') return json({ error: 'backupSuffix must be a string' }, { status: 400 });
    options.backupSuffix = body.backupSuffix;
  }
  if (body.allowIncomplete !== undefined) {
    if (typeof body.allowIncomplete !== 'boolean') return json({ error: 'allowIncomplete must be a boolean' }, { status: 400 });
    options.allowIncomplete = body.allowIncomplete;
  }
  if (body.confirmBusy !== undefined) {
    if (typeof body.confirmBusy !== 'boolean') return json({ error: 'confirmBusy must be a boolean' }, { status: 400 });
    options.confirmBusy = body.confirmBusy;
  }
  if (body.planDigest !== undefined && typeof body.planDigest !== 'string') {
    return json({ error: 'planDigest must be a string' }, { status: 400 });
  }

  const result = mode === 'dry-run'
    ? await prepareSessionRestore(sessionId, options)
    : await applySessionRestore(sessionId, {
        ...options,
        ...(typeof body.planDigest === 'string' ? { planDigest: body.planDigest } : {}),
      });

  if (!result.ok) {
    return json(failureBody(result), { status: result.status });
  }
  return json({
    ...planBody(result),
    sessionId,
    mode: mode as RestoreMode,
    direction: direction as RestoreDirection,
  });
}

/** Bindings for the restore route; mount under `/api/sessions`. */
export const restoreBindings: HandlerBinding[] = actionBindings(
  restoreChangesAction,
  '/api/sessions/:sessionId/changes/restore',
);
