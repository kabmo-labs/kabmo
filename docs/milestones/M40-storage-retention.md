# Storage overview and retention

Research, 2026-12-16. Question: `~/.kabmo` now holds a SQLite database with WAL, change
journal blobs with no global prune (owed by M23), wiki mirrors, marketplace caches, TLS
files and plugin data. Can an operator see where the space goes and set retention rules
that prune safely, without deleting a session's active data?

Status: **done** — bounded disk/DB report, orphan-blob detection, dry-run/apply retention with audit, compaction guard, CLI and storage settings landed (2026-12-17).

## 1. What exists today

| Store | Location / module | Current retention |
|---|---|---|
| Database | `KABMO_DB_PATH` default `~/.kabmo/db.sqlite` (+ WAL/SHM) | per-session delete purges that session's rows (`delete.server.ts`); no global size view or vacuum |
| Notification outbox | `notification_events` (`src/server/lib/notifications/store.server.ts`) | pruned on every write to a capped row count |
| Change journal | `<dataDir>/changes/` (`changes/paths.server.ts`, `blobs.server.ts`) | per-session purge on session delete; **blob prune is owed** (M23 §10.4); blobs up to 32 MB each |
| Wiki mirrors | `<dataDir>/wiki/` (`wiki/mirror.server.ts`) | none documented |
| Marketplace/plugin cache | `<dataDir>/marketplace/`, installed plugin dirs | none documented |
| Secrets/config | `auth.json`, `dictation.json`, `connect-identity.json`, `tls/` | must never be pruned by size rules |
| Usage index | `usage_rollup`, `usage_index_file` in DB | version rebuild; no retention bound stated |
| Memory reading | `src/server/lib/lifecycle/memory.ts`, `GET /api/health` | reports process footprint, not disk |

`kabmo doctor` reports paths and versions but no disk breakdown. There is no UI showing
storage, no retention policy settings, no orphan-blob cleanup and no compaction action.

## 2. Storage report

- **Server route** `GET /api/storage` (and CLI summary in `kabmo doctor`) returns a bounded
  inventory:
  - database file size, WAL size, page count/free pages, per-table approximate size
    (`dbstat` if available in the pinned SQLite build — verify in Phase 0 — else row
    counts plus total size with a stated approximation);
  - data-dir groups: `changes/` (journal bytes + blob bytes + orphan candidates), `wiki/`,
    `marketplace/`, `tls/`, `plugins`/plugin dirs, `auth`/config (sizes only, never
    contents), and unknown loose files with their size;
  - counts by session where useful (largest journal sessions) capped to a top-N list.
- Scanning a large data dir must be off the request hot path if slow: cache with a short
  TTL and expose `scannedAt`, consistent with the memory probe cache. Never follow
  symlinks outside the data dir.
- UI: Settings → About/Storage section (or a Storage block near Usage) with bars/rows,
  total, last scan, and actions: "Scan now", "Prune preview", "Compact database".

## 3. Retention rules

Each rule is opt-in with a preview showing what would be removed:

- **Change journal blobs**: delete blobs not referenced by any retained journal record,
  and allow a per-session age/size cap. Crucially, retention must keep references honest
  with M30 restore: a pruned blob leaves a `pruned` note so a diff/restore reports
  `unavailable` instead of `unknown` (M23 §10.4 already states this shape).
- **Wiki mirrors**: max age / max total bytes; regenerable, so safe once the panel can
  refetch. Keep a "pinned" marker if the wiki page is read offline in v1? Decide in Phase 1.
- **Marketplace/registry cache**: refetchable, short retention; never delete installed
  plugin directories.
- **Usage index / old rollup rows**: keep rollups (small by design); if a retention is
  offered it must state that historical analytics windows shrink.
- **Database compaction**: checkpoint WAL; `VACUUM` only inside a maintenance window with
  an exclusive lock and a size/time budget, never during a streaming run if it blocks the
  singleton DB for long; measure lock time on a real DB before offering it in the UI.
- **Protected paths**: secrets (`auth.json`, `dictation.json`, `connect-identity.json`,
  `tls/`, session secret) and active-session state are never candidates. A rule targets a
  named store, not "everything older than N days".

## 4. Execution model

- A shared maintenance runner module (globalThis timer like the schedule runner, serial,
  one pass at a time) executes due rules; dry-run produces a plan `{ store, count, bytes,
  samples }`.
- Every prune writes an audit record (count/bytes/store/timestamp) visible in the Storage
  view; deletions are logged with paths truncated and never with file contents.
- `kabmo doctor` prints the same summary; a `kabmo storage prune --dry-run` CLI can run
  with the server stopped.

## 5. Risks and non-goals

- **Deleting user data**: preview + confirmation + per-store scope; no catch-all age rule.
- **Active sessions**: never prune a journal/blob currently being written; check active
  session ids and recent mtime window.
- **Database lock**: VACUUM/checkpoint under live traffic needs measurement; default off.
- **Symlinks/traversal**: inventory and prune resolve under the data dir only.
- **Non-goals**: backing up data (M34), cloud storage quotas, pruning omp's own session
  tree outside `~/.kabmo`.

## 6. Verification plan

1. Inventory tests on a temp data dir with fixture files, a symlink escaping the root, a
   missing store, and a DB with known tables: sizes bounded, no follow of symlinks.
2. Orphan blob detection: referenced blobs kept, unreferenced deleted only on apply,
   dry-run mutates nothing; journal records get `pruned` notes.
3. Retention rule tests: age/size edges, protected store refusal, active-session guard,
   audit rows, serialized runner behavior.
4. DB maintenance smoke on a copied database: checkpoint/VACUUM preserves `PRAGMA
   integrity_check` and reports before/after bytes and lock time.
5. CLI doctor output and UI desktop + phone smoke; confirm a session delete still purges
   its own journal as before.

## 7. Recommendation

Ship a read-only storage report first (server route + Settings view + CLI doctor), then
dry-run retention for regenerable caches and orphan change blobs, then guarded
compaction. This also supplies the shared accounting M34's backup UI needs.
