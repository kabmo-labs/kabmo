# Session checkpoints and workspace restore

Research, 2026-12-16. Question: the change journal already stores `before`/`after` blobs for
every file a run mutated. Can an operator say "put the workspace back to how it was before
this run" (or "restore just this file") safely, with a preview and explicit conflict rules?

Status: **partial** — planner, executor, dry-run/apply route, conflict dialog and changed-files/diff actions landed; the informational git-recreate hint is owed (2026-12-17).

## 1. What exists today

| Piece | File | Job |
|---|---|---|
| Journal records | `src/server/lib/changes/records.ts` | `change` records carry `path`, `op`, `before`, `after` blob keys, `toolCallId`, `runId`, `runAt` |
| Blob store | `src/server/lib/changes/blobs.server.ts` | content-addressed gzip blobs; `before`/`after` `null` = absent, `undefined` = not stored (over 32 MB cap) or race |
| Reader | `src/server/lib/changes/reader.server.ts`, `journal-read.server.ts` | lists changes, computes net diff and `+`/`-` stats per run window |
| Routes | `src/server/routes/sessions/changes.ts` | `GET /api/sessions/:id/changes`, `/changes/diff`, `/changes/stats` |
| Capture | `capture-fs.server.ts`, `capture-bash.server.ts`, `capture-client-write.server.ts`, `scan.server.ts` | records tool writes, bash mutations and scan-discovered writes |
| History decision | `docs/milestones/M23-change-journal.md` §10.4 | states "restore this run" is a feature built **on** the journal, left out of M23 |

The journal is append-only per session and includes `note` records for writes it could not
capture (`too-large`, `opaque-command`, `scan-budget`, `snapshot-race`). M23 also left blob
retention pruning owed, so any restore feature must account for missing/pruned blobs rather
than assume the history is complete.

## 2. Restore semantics (the hard part)

A restore is a write to the user's working tree, so the feature needs one explicit rule set:

1. **Unit of restore**: one file change, one run window (`runId`/`runAt`), or one session's
   cumulative changes between two points. Default to the smallest unit.
2. **Direction**: `before` restores the file to pre-change content; restoring a deletion
   recreates the file; restoring a creation deletes it.
3. **Precondition check**: before writing, compare the current file digest with the
   journal's `after` blob digest (or mtime/hash). If the file drifted after the run, the
   restore is a conflict, shown as a per-file choice: overwrite, skip, or save the current
   content as a `.restore-backup-*` sibling — never silently clobber edits made later.
4. **Missing blobs**: an `undefined` side is refused by name ("the journal did not capture
   the previous content of X: too large"), never treated as empty file.
5. **Path safety**: every target resolves inside the session's workspace root; renames
   handle `from`/`path` in order; symlinks are refused or resolved explicitly; no writes
   outside the root.
6. **Git honesty**: the restore is a working-tree write. If the path is tracked and clean,
   the preview shows that git can recreate the old version instead; if the file has
   uncommitted changes, rule 3 applies.

## 3. Proposed design

- **Pure planner** in `src/shared/lib/changes/restore-plan.ts`: given journal records,
  current file digests and selected target, return ordered actions
  (`write`, `delete`, `mkdir`, `skip`, `conflict`) with reasons. No I/O, fully testable.
- **Server executor** `src/server/lib/changes/restore.server.ts`: re-validates the root,
  applies actions atomically per file (temp file + rename), records a **new journal note**
  describing the restore itself (source `restore`, original tool attribution retained), and
  emits the existing fs realtime signal so open files/search/git refresh.
- **Routes** under `/api/sessions/:sessionId/changes/restore`: `POST` with
  `{ runId?, path?, direction: 'before' | 'after', mode: 'dry-run' | 'apply' }`; dry-run
  returns the plan and conflicts; apply refuses if the plan changed since dry-run.
- **UI**: the per-run change list and diff already exist in the timeline
  (`useSessionChanges`, `src/client/hooks/chat/timeline/session-changes.ts`). Add a
  "Restore" action beside a file and "Restore this run" at the run summary, opening a
  confirmation dialog that lists every write/delete/conflict. Phone gets the same dialog in
  its pane, not a disabled button.

## 4. Interaction with M23's owed work

- **Blob prune** must not delete a blob referenced by a retained journal; if retention
  drops a blob, the record keeps a `pruned` note so restore reports `unavailable` rather
  than `unknown`. This feature depends on that contract.
- **Restore is not rewind.** Rewind truncates the conversation JSONL (`chat/rewind.ts`);
  restore changes files on disk. The UI must name which one it is doing.

## 5. Risks and non-goals

- **Bash mutations can be incomplete** (opaque commands, `too-large`, scan budget). The
  plan must report gaps explicitly and refuse a whole-run restore that claims completeness
  it cannot provide.
- **Concurrent writers**: an agent still running in the session must be stopped or warned
  before apply; otherwise a new tool write races the restore. Require the session to be
  idle (or confirm) before applying.
- **Content safety**: blobs are user source; restore only writes into the workspace root,
  never follows a path outside it, and runs with the same auth/workspace gates as fs
  writes.
- **Non-goals**: git history rewriting, restoring files not journaled by Kabmo/omp,
  cross-session workspace snapshots in v1.

## 6. Verification plan

1. Pure planner cases: create/edit/delete/rename sequences, net before/after, drifted
   current file (conflict), missing `before`/`after`, path traversal, symlink, directory
   creation needed, multiple edits to one file in one run.
2. Route dry-run vs apply: apply refuses a mutated plan; missing blob returns a sentence
   naming the file and reason; restore of a creation deletes only that file.
3. Live server smoke on a temp workspace: run a scripted edit + bash `sed` + `rm`, restore
   the run, verify contents byte-for-byte, and confirm open editor/search/git update via
   the realtime path.
4. Auth/workspace gate tests: restore outside an allowed root is refused with 403.
5. Confirm a restore itself is visible in the journal and in the next diff read.

## 7. Recommendation

Ship in two phases. Phase 1: planner + dry-run + single-file restore with conflict
refusal. Phase 2: run-level restore, restore-backup files, UI in the run change list and
diff panel. Treat missing/capped blobs as a first-class refusal, not a best-effort write.
