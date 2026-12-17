# Cross-session transcript search

Research, 2026-12-16. Question: can an operator ask one question across every stored
conversation — "where did we discuss the WebSocket reconnect bug?" — and jump straight to
the message, without opening sessions one by one?

Status: **planned** — research and design only; nothing implemented (2026-12-17).

## 1. What exists today

| Piece | File | Job |
|---|---|---|
| Sidebar filter | `src/client/hooks/chat/omp/sidebar-filter.ts` | matches a query against session **title** and **id** only |
| Session list | `src/server/routes/sessions/list.ts` | returns folders, sessions and live stream statuses |
| In-chat find | `src/client/components/workspace/chat-timeline/TranscriptFind.tsx` | scans the **already loaded** rows of the open session |
| File search | `src/client/components/workspace/search-panel/`, `src/shared/lib/fs/search-list.ts` | ripgrep over workspace files, virtualized results |
| Usage index | `src/server/lib/usage/index-schema.server.ts` | incremental per-file index pattern (`usage_index_file`: offset, size, mtime) |

The sidebar search is a filter, not a search engine: a session that never mentions the
query in its title is invisible. The chat's own find (`Alt+/`) only sees the window the
timeline loaded; it cannot search other sessions, thinking blocks, tool output or older
history outside the loaded slice. There is no `/api/.../search` route for sessions.

Transcripts live in two stores: omp's JSONL files under the agent sessions directory
(discovered by `@kabmo-labs/kabmo-omp/session-locator`), and Kabmo/harness rows
(`chat_sessions`, `acp_transcripts`, `acp_frames`, `harness_sessions`). A search feature
must cover both without re-parsing a 3 GB session tree per keystroke — the same wall the
usage index already solved (see its header comment: a full rescan measured 3.8–8.0 s on
1 227 files / 1 580 MB).

## 2. Proposed product shape

- **One query box in the sidebar** (desktop and phone) with a mode switch or grouped
  results: Sessions (existing title/id filter) / Transcripts (new).
- Results grouped by workspace → session, each hit showing role/kind (`prompt`, `answer`,
  `thinking`, tool name), surrounding snippet with the term marked, and timestamp.
- Selecting a hit opens the session at that message (`?sessionId=…` plus an anchor the
  timeline can scroll to and highlight, reusing the reveal behaviour in `TranscriptFind`).
- Filters: workspace, harness, date range, role/kind (`user`, `assistant`, `tool`, `all`).
- Result cap and `truncated` flag, as the workspace search does with
  `MAX_SEARCH_RESULTS`, because a common word can match tens of thousands of lines.

## 3. Index design

SQLite FTS5 in `~/.kabmo/db.sqlite` (verify FTS5 availability in the pinned Bun SQLite
before Phase 1) beside the transcript rows:

- `transcript_search_doc` — one row per searchable unit: `(session_id, message_id, kind,
  role, at, text)` with an external-content FTS5 table; `session_id`, `at`, `kind`
  indexed for filters.
- `transcript_search_file` — the incremental cursor, mirroring `usage_index_file`:
  `(session_file, size, mtime_ms, indexed_at, last_offset)`.
- **Two writers**: a backfill scan (bounded batches, resumable at boot like the usage
  index) and a live append pass fed by the existing session/settle hooks. A torn JSONL
  line is skipped and retried on the next pass, never indexed as partial text.
- **Normalization** reuses the read paths that already normalize rows for the timeline
  (`normalizeTranscriptRows` / message mapping) so a hit points at the same `messageId`
  the client renders. ACP transcripts and `acp_frames` are indexed through their own
  decoder; tool output is indexed but capped per record to bound index size.
- **Rebuild** is a versioned drop-and-rescan (`USAGE_INDEX_VERSION` pattern), run off the
  request path with progress reported.

## 4. API and UI

- `GET /api/sessions/search?q=&workspace=&harness=&kind=&from=&to=&limit=` → grouped hits
  with cursor, total-capped notice and `truncated`; validated and rate-shaped like the
  search route (`src/server/routes/fs/search.ts`).
- Reuse the virtualized list arithmetic (`shared/lib/fs/search-list.ts`) or a sibling
  module rather than the flat `.map` the sidebar uses; result rows can be thousands.
- Debounced query cancels the previous request; no request while the sidebar is closed.
- The account scoping rule follows the auth guard: when UI auth is on, only sessions the
  account can see are searched — never a global index leak.

## 5. Risks and non-goals

- **Index growth**: tool output dominates transcripts. Cap indexed per-record text and
  store only excerpts; the full text stays in the transcript on jump.
- **Staleness**: omp buffers writes; a live hit may appear a beat late. The append pass
  plus a dirty signal on run settle is acceptable; a missed hook self-heals on the next
  scan.
- **Search relevance**: FTS5 ranking is lexical; no embeddings in v1.
- **Non-goals**: semantic search, editing from a result, searching files (already the
  Search panel).

## 6. Verification plan

1. Index a fixture of mixed JSONL (user, answer, thinking, tool calls, malformed line,
   pruned/renamed session) and assert hits point at the timeline's own `messageId`.
2. Incremental pass on appends only: re-run leaves row count and index size stable;
   version bump rebuilds cleanly.
3. Query with workspace/harness/date/kind filters, empty query, no matches, 5 000+ hits
   cap, and a very long minified tool-output record.
4. UI proof on desktop and phone: type a query, open a hit, land on the message with the
   highlight; closing the sidebar issues no request.
5. Auth-on run: account A cannot find account B's session text.

## 7. Recommendation

Build it as a server-side index with incremental file cursors, not a client scan. The
incremental pattern and virtualized result arithmetic already exist in the codebase; the
new work is the FTS schema, the two writers, and the reveal anchor. Phase 1: index +
route + sidebar transcript results. Phase 2: filters, live append, jump-to-message.
