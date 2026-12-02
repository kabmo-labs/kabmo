/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which harness owns a session, persisted.
 *
 * The live registry (`registry.ts`) answers this for a session THIS process is
 * running, in a `WeakMap` keyed by the session object. That is the right answer
 * for "is it live" and the wrong one for "which agent produced this chat": a
 * closed tab, a restart, or a second Kabmo instance on the same database all lose
 * the map, and the sidebar then has nothing to draw.
 *
 * So a spawn writes one row here, and the sidebar reads it. Without it EVERY row
 * was reported as `omp-rpc` (`sidebar-data.server.ts` filled the field from
 * `DEFAULT_HARNESS_ID`), which is indistinguishable from "not tracked" — the
 * mark beside a session name told the reader `omp` no matter which agent ran it.
 *
 * The agent's own session id is stored beside ours because ACP can answer a
 * DIFFERENT id than the one asked for (a `session/load` that forks), and resuming
 * a chat has to send the AGENT's id, not Kabmo's.
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';

const HARNESS_SESSIONS_SQL = `
  CREATE TABLE IF NOT EXISTS harness_sessions (
    session_id TEXT PRIMARY KEY,
    harness TEXT NOT NULL,
    -- The id the AGENT reported. Empty for omp's RPC sessions, whose id is
    -- Kabmo's own (omp generates it and both sides use it).
    agent_session_id TEXT NOT NULL DEFAULT '',
    cwd TEXT NOT NULL DEFAULT '',
    -- The saved account whose home spawned this chat. Empty means the host
    -- login, which is what every row written before accounts existed means.
    account_id TEXT NOT NULL DEFAULT '',
    -- What the chat is CALLED. An ACP agent writes no session file, so omp's
    -- JSONL discovery — the thing that names every omp row — has nothing to
    -- read, and every recorded chat drew "Untitled" forever while the user's own
    -- first line sat unused. Holds the agent's own title when it published one,
    -- else the first prompt; see harness/session-title.server.ts.
    title TEXT NOT NULL DEFAULT '',
    -- '' for a chat Kabmo spawned; 'imported' for one discovered in the
    -- agent's own history. The marker decides two behaviours that must not be
    -- guessed: a restore is allowed only for an imported chat, and Delete must
    -- never remove the agent's own transcript behind the user's back.
    origin TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_harness_sessions_harness
    ON harness_sessions (harness);
`;

/**
 * The additive column for a database created before `title` existed.
 *
 * `CREATE TABLE IF NOT EXISTS` leaves an existing table alone, so a row written
 * by an older build would miss the column and every read of it would fail —
 * including the sidebar's, which selects the whole table.
 */
const HARNESS_SESSIONS_MIGRATIONS = [
  `ALTER TABLE harness_sessions ADD COLUMN title TEXT NOT NULL DEFAULT '';`,
  `ALTER TABLE harness_sessions ADD COLUMN origin TEXT NOT NULL DEFAULT '';`,
  `ALTER TABLE harness_sessions ADD COLUMN account_id TEXT NOT NULL DEFAULT '';`,
];

/**
 * Saved CLI homes for Codex, Claude and Antigravity.
 *
 * A row is a pointer, never a credential: the token stays in the CLI's own file
 * under `home_path`. `identity` is the display copy read from that token, and
 * `verified_at` says when Kabmo last confirmed it, not when it will stay valid.
 */
const HARNESS_ACCOUNTS_SQL = `
  CREATE TABLE IF NOT EXISTS harness_accounts (
    id TEXT PRIMARY KEY,
    harness TEXT NOT NULL,
    label TEXT NOT NULL,
    home_path TEXT NOT NULL,
    identity TEXT NOT NULL DEFAULT '{}',
    auth_kind TEXT NOT NULL DEFAULT 'unknown',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    verified_at INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_harness_accounts_harness
    ON harness_accounts (harness);
`;

/** One active account per harness. An absent row means the host login. */
const HARNESS_ACCOUNT_SELECTION_SQL = `
  CREATE TABLE IF NOT EXISTS harness_account_selection (
    harness TEXT PRIMARY KEY,
    account_id TEXT NOT NULL
  );
`;

/**
 * What each agent reported, persisted.
 *
 * The probe cache lived only in memory for the process lifetime, so EVERY server
 * restart — including a `bun --hot` reload — emptied it and every harness went
 * back to `not probed` even though the user had pressed Check status a minute
 * earlier. The answer is a property of the INSTALLED BINARY, not of the process,
 * so it belongs on disk; `probed_at` is what keeps the TTL meaningful (the file
 * it describes can still change under an update).
 *
 * One row per harness: a probe REPLACES the previous one, and the whole payload
 * is a single JSON document because nothing queries into it.
 */
const HARNESS_PROBES_SQL = `
  CREATE TABLE IF NOT EXISTS harness_probes (
    harness TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    probed_at INTEGER NOT NULL
  );
`;

/**
 * Goal mode on a transport that has no `/kabmo-mode` extension.
 *
 * An ACP agent other than omp carries no extension, so the goal record cannot
 * live in a transcript. Kabmo owns it here: the composer's actions write this
 * row, the goal driver reads it after every turn, and the modes route answers
 * from it on reload. `plan` is mirrored too, because a dead ACP session has no
 * selector left to ask.
 */
const HARNESS_GOAL_STATE_SQL = `
  CREATE TABLE IF NOT EXISTS harness_goal_state (
    session_id TEXT PRIMARY KEY,
    record TEXT,
    continuation TEXT,
    plan INTEGER NOT NULL DEFAULT 0,
    max_turns INTEGER,
    turns INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
`;

/** The last usage an ACP agent reported, so the Context ring survives a reload
 *  of a chat whose process is gone (omp has its JSONL to re-read; this doesn't). */
const HARNESS_USAGE_STATE_SQL = `
  CREATE TABLE IF NOT EXISTS harness_usage_state (
    session_id TEXT PRIMARY KEY,
    used INTEGER NOT NULL DEFAULT 0,
    size INTEGER NOT NULL DEFAULT 0,
    cost REAL NOT NULL DEFAULT 0,
    messages INTEGER NOT NULL DEFAULT 0,
    prompts INTEGER NOT NULL DEFAULT 0,
    assistants INTEGER NOT NULL DEFAULT 0,
    model_provider TEXT NOT NULL DEFAULT '',
    model_id TEXT NOT NULL DEFAULT '',
    updated_at INTEGER NOT NULL
  );
`;

/**
 * Harnesses the USER added, as opposed to the ones this build ships.
 *
 * A row is the whole definition: the launch line, the label and the initial the
 * UI draws. Kept in a table rather than `app_settings` because the roster is
 * read on every catalog answer and written one row at a time — the same reason
 * `harness_sessions` is a table.
 */
const CUSTOM_HARNESSES_SQL = `
  CREATE TABLE IF NOT EXISTS custom_harnesses (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    initial TEXT NOT NULL,
    command TEXT NOT NULL,
    env TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
`;

/**
 * The transcript an ACP session records for itself.
 *
 * A chat Kabmo spawns server-side (an orchestration worker, a CLI child) has no
 * tab, and the client is the only writer of `chat_sessions` for an ACP chat.
 * The driver folds the frames it already receives into this table, and the
 * loader reads it only when `chat_sessions` is empty — so an open tab's richer
 * row (attachment chips, notices) is never overwritten by the fallback.
 */
const ACP_TRANSCRIPTS_SQL = `
  CREATE TABLE IF NOT EXISTS acp_transcripts (
    session_id TEXT PRIMARY KEY,
    messages TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
`;

/**
 * The raw `session/update` notifications an ACP session received.
 *
 * The transcript is Kabmo's REFACTORED view (one row per message, tool calls
 * folded in). The raw panel is the place a user checks what the agent actually
 * sent, so it reads these frames — the original ACP payloads — not the fold.
 * `kind`/`role` are denormalized at write time so the panel can page and filter
 * without parsing every payload.
 */
const ACP_FRAMES_SQL = `
  CREATE TABLE IF NOT EXISTS acp_frames (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    method TEXT NOT NULL,
    kind TEXT NOT NULL,
    role TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS acp_frames_session ON acp_frames(session_id, id);
`;

/**
 * The Todos panel's list for a chat with no live ACP process.
 *
 * ACP publishes its plan as session updates, not as an omp JSONL entry, so the
 * last selected entries are mirrored here. `entries` is the JSON array the panel
 * consumes; the tracker has already chosen the main checklist and excluded
 * markdown/child plans.
 */
const ACP_PLAN_STATE_SQL = `
  CREATE TABLE IF NOT EXISTS acp_plan_state (
    session_id TEXT PRIMARY KEY,
    entries TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS acp_plan_documents (
    session_id TEXT PRIMARY KEY,
    documents TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
`;

/** Idempotent: created on every database open, like every other feature table. */
export async function ensureHarnessSchema(db: DbClient): Promise<void> {
  await db.exec(HARNESS_SESSIONS_SQL);
  await db.exec(HARNESS_ACCOUNTS_SQL);
  await db.exec(HARNESS_ACCOUNT_SELECTION_SQL);
  await db.exec(CUSTOM_HARNESSES_SQL);
  await db.exec(HARNESS_PROBES_SQL);
  await db.exec(HARNESS_GOAL_STATE_SQL);
  await db.exec(HARNESS_USAGE_STATE_SQL);
  await db.exec(ACP_TRANSCRIPTS_SQL);
  await db.exec(ACP_FRAMES_SQL);
  await db.exec(ACP_PLAN_STATE_SQL);
  for (const migration of HARNESS_SESSIONS_MIGRATIONS) {
    try {
      await db.exec(migration);
    } catch {
      // Already present — a fresh install gets the column from the DDL above.
    }
  }
}
