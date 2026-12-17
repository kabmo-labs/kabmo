/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Shapes shared by the pure restore planner, its server executor and the
 * client preview. No behaviour lives here.
 */

export type RestoreDirection = 'before' | 'after';
export type RestoreConflictChoice = 'overwrite' | 'skip' | 'backup';
export type RestoreConflictPolicy = 'refuse' | RestoreConflictChoice;

/** One side of a journal record: absent (`null`), present, or unavailable. */
export interface RestoreBlobSide {
  /** Blob key: `null` = file absent, `undefined` = not captured/pruned. */
  key: string | null | undefined;
  /** SHA-256 hex of UTF-8 content; `null` = absent, undefined = unavailable. */
  digest?: string | null;
  /** UTF-8 content; `null` = absent, undefined = unavailable. */
  content?: string | null;
  /** Why unavailable: too-large, snapshot-race, pruned, unreadable, … */
  reason?: string;
  /** Content cap in bytes when the reason is `too-large`. */
  limitBytes?: number;
}

export interface RestoreJournalRecord {
  at: number;
  runId?: string;
  runAt?: number;
  path: string;
  from?: string;
  op: 'create' | 'update' | 'delete' | 'rename';
  displayPath?: string;
  tool?: string;
  agent?: string;
  parent?: string;
  toolCallId?: string;
  source?: string;
  before: RestoreBlobSide;
  after: RestoreBlobSide;
}

export interface RestoreCurrentEntry {
  exists: boolean;
  kind?: 'file' | 'directory' | 'symlink';
  digest?: string | null;
  content?: string | null;
}

export interface RestoreGap {
  at: number;
  reason: string;
  detail?: string;
  runId?: string;
  runAt?: number;
  path?: string;
}

export interface RestoreScope {
  path?: string;
  runId?: string;
  from?: number;
  to?: number;
}

export interface RestoreAttribution {
  tool?: string;
  agent?: string;
  parent?: string;
  toolCallId?: string;
  runId?: string;
  runAt?: number;
}

export type RestoreSkipReason =
  | 'outside-root'
  | 'invalid-path'
  | 'symlink'
  | 'is-directory'
  | 'parent-not-directory'
  | 'missing-blob'
  | 'no-change'
  | 'already-matches'
  | 'conflict-skipped'
  | 'backup-unavailable'
  | 'backup-exists';

export type RestoreAction =
  | {
      kind: 'write';
      path: string;
      displayPath: string;
      content: string;
      digest: string;
      bytes: number;
      priorContent?: string | null;
      /** Set on a drift backup sibling: the target file it was saved for. */
      backupOf?: string;
      overwroteConflict?: boolean;
      attribution?: RestoreAttribution;
    }
  | {
      kind: 'delete';
      path: string;
      displayPath: string;
      priorContent?: string | null;
      overwroteConflict?: boolean;
      attribution?: RestoreAttribution;
    }
  | { kind: 'mkdir'; path: string; displayPath: string }
  | { kind: 'skip'; path: string; displayPath: string; reason: RestoreSkipReason; detail: string }
  | {
      kind: 'conflict';
      path: string;
      displayPath: string;
      reason: 'current-drifted';
      detail: string;
      currentExists: boolean;
      currentDigest?: string | null;
      expectedExists: boolean;
      expectedDigest?: string | null;
    };

export interface RestorePlanSummary {
  writes: number;
  deletes: number;
  mkdirs: number;
  skips: number;
  conflicts: number;
  backups: number;
}

export interface RestorePlan {
  workspaceRoot: string;
  direction: RestoreDirection;
  scope: RestoreScope;
  actions: RestoreAction[];
  gaps: RestoreGap[];
  complete: boolean;
  fingerprint: string;
  summary: RestorePlanSummary;
}

export interface RestorePlanInput {
  workspaceRoot: string;
  records: readonly RestoreJournalRecord[];
  current: Readonly<Record<string, RestoreCurrentEntry>>;
  symlinks?: readonly string[];
  scope: RestoreScope;
  direction: RestoreDirection;
  choices?: Readonly<Record<string, RestoreConflictChoice | undefined>>;
  conflictPolicy?: RestoreConflictPolicy;
  gaps?: readonly RestoreGap[];
  backupSuffix?: string;
}

export interface RestoreSelection {
  records: RestoreJournalRecord[];
  targetPath?: string;
  invalidScope?: { raw: string; reason: 'outside-root' | 'invalid-path'; detail: string };
}
