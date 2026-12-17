# Backup, restore and data portability

Research, 2026-12-16. Question: an install's state is spread across `~/.kabmo/db.sqlite`,
the change-journal blobs, wiki mirrors, TLS/config files and plugin data. Can `kabmo backup`
and a restore path capture that consistently and let a user move it to another machine —
without dumping secrets into a shared archive by accident?

Status: **partial** — consistent snapshot archive, checksum/secret rules, CLI backup/restore, download/inspect routes and UI landed; server-applied restore while running is deliberately CLI-only and scheduled backups are owed (2026-12-17).

## 1. What exists today

| Piece | File / location | Notes |
|---|---|---|
| Database | `KABMO_DB_PATH` default `~/.kabmo/db.sqlite` (+ `-wal`, `-shm`) | path from `@kabmo-labs/kabmo-paths/paths`; singleton on `globalThis` |
| Change journal | `<dataDir>/changes/` (`src/server/lib/changes/paths.server.ts`, `blobs.server.ts`) | per-session JSONL + content-addressed gzip blobs; no global prune yet (M23 §10.4) |
| Secrets/config | `<dataDir>/auth.json`, `dictation.json`, `connect-identity.json`, `tls/` | auth hash/session secret, API key, pairing identity, certs |
| Caches/mirrors | `<dataDir>/wiki/`, `<dataDir>/marketplace/`, `images/` etc. | regenerable or downloaded |
| Plugin data | `plugin_kv`/`plugin_records` tables in DB + plugin-specific files (e.g. kanban `<dataDir>/kanban`) | plugin-owned; not all in the DB |
| CLI | `src/cli/lib/commands/` — `doctor`, `logs`, `plugin`, `restart`, `serve`, `session`, `status`, `stop`, `update` | no backup/restore/export command |
| Session export only | `/api/sessions/:id/export` (Markdown) and `/export/html` | one transcript, not install state |

`kabmo doctor` reports paths and versions; nothing writes or reads a portable archive of
the state. Copying `~/.kabmo` while the server runs risks a hot SQLite file and a torn
WAL.

## 2. Archive shape

A backup is a single archive (`.tar.gz` or `.zip`) with a manifest:

```
manifest.json        { formatVersion, kabmoVersion, createdAt, sourceHost, includes: [...] , checksums }
db/kabmo.sqlite      consistent SQLite snapshot (WAL checkpointed)
changes/…            optional change journal per session
config/…             selected non-secret files (folders list lives in DB, settings in DB)
plugin-data/…        optional plugin-owned directories enumerated by a registry hook
```

- **Consistency**: use SQLite's online backup (`VACUUM INTO` to a temp file, or Bun's
  sqlite backup API if available in the pinned runtime — measure) rather than copying the
  live file, then include the snapshot. Never copy `-wal`/`-shm` beside a plain copy.
- **Contents are opt-in by group**: `settings`, `sessions-metadata` (folders, pins,
  archives, schedules), `ui-state`, `change-journal`, `plugin-data`, `secrets`.
  Default backup **excludes secrets** (`auth.json`, `dictation.json`,
  `connect-identity.json`, `tls/`, tokens in DB) and says so in the manifest. A `--secrets`
  opt-in requires an explicit flag and a warning; an encrypted archive (passphrase) is a
  phase 2 option, not a default pretending to be secure.
- **Checksums** per file in manifest; restore verifies before writing anything.
- **Restore mode**: into a stopped server (or maintenance mode) to a target data dir;
  refuses to overwrite a non-empty dir unless `--force` after a backup of the current
  state; DB schema version check refuses a future format with a sentence.

## 3. Interfaces

- **CLI**: `kabmo backup <path> [--include=…] [--secrets]`, `kabmo restore <path>
  [--into=…] [--include=…] [--force]`. `kabmo doctor` gains a storage summary (sizes of
  DB, WAL, changes, wiki, plugin dirs) — shared with the storage view in M40.
- **Server routes** (only while the server is running and safe): `GET /api/storage` summary,
  `POST /api/storage/backup` streams a download via the existing download mechanism (native
  shells only fetch HTTP URLs, see Desktop-Integration Downloads), `POST /api/storage/import`
  with upload and validation. Import must refuse while runs are active or require an
  explicit pause.
- **UI**: Settings → About or a Storage section: "Backup now" downloads an archive; "Restore
  from file" requires typing confirmation and warns it replaces state; never silently
  merges.

## 4. Portability questions to answer in the build phase

- **Machine paths**: folders store absolute paths. On restore to another machine, paths
  that do not exist must be shown as unresolved rows, not silently dropped or rewritten.
- **Session transcripts outside Kabmo**: omp sessions live in `~/.omp/...`, not in
  `~/.kabmo`. A Kabmo backup captures Kabmo state; exporting conversations remains the
  session Markdown/HTML export. The docs must state this boundary.
- **Plugin-owned dirs**: add a small manifest/registration convention so backup knows
  `<dataDir>/kanban` exists (or plugin hooks declare `backupPaths`). Unknown plugin dirs
  are still included under `plugin-data/` but labelled best-effort.
- **Keys**: restoring `auth.json` from another install changes the password/session secret;
  keeping secrets out by default protects this.

## 5. Risks and non-goals

- **Hot writes**: active runs can mutate DB and session files; snapshot consistency needs a
  measured checkpoint/backup procedure, and restore needs a stop-the-world boundary.
- **Archive bombs / traversal**: restore validates every entry path (no absolute/`..`),
  caps uncompressed size and file count before extracting.
- **Non-goals**: backing up the omp binary or agent CLI data, cloud sync, automatic
  scheduled backups in v1 (a schedule-triggered backup can come later via `kabmo backup`).

## 6. Verification plan

1. Round-trip on a temp data dir: create folders, settings, schedule, prompt history,
   kanban/plugin file, change journal; backup; restore into a new dir; compare queries and
   files.
2. Hot-server backup: run a streaming session during backup; restored DB passes
   `PRAGMA integrity_check` and contains a consistent point-in-time snapshot.
3. Secret exclusion: default archive has no `auth.json`/token rows; `--secrets` includes
   them and manifest records the flag; restore with mismatched format refuses.
4. Restore safety: path traversal entry refused, non-empty target refused without force,
   corrupted checksum refused before any write.
5. CLI/doctor smoke and a real browser download through a native shell path if feasible
   (HTTP attachment, never a `blob:`).

## 7. Recommendation

Implement `kabmo backup`/`restore` first around a consistent SQLite snapshot plus opt-in
groups, with secrets excluded by default. Add the settings download/import UI and storage
summary afterward, sharing the storage accounting with M40.
