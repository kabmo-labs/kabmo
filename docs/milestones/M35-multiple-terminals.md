# Multiple terminals per session

Research, 2026-12-16. Question: the right-panel terminal keeps one PTY per Kabmo session,
persisted as `terminal.id`. Can a session hold several shells — tabs, maybe a split on
desktop — with rename, adoption of a live shell from another tab, and the same lifecycle
guarantees the single terminal already earned?

Status: **partial** — tab strip, legacy migration, lazy connect, close/rename, inventory adoption and server forget route landed; optional desktop split view is owed (2026-12-17).

## 1. What exists today

| Piece | File | Job |
|---|---|---|
| Registry | `src/server/lib/terminal/runtime.server.ts` | `MAX_TERMINALS = 8` live shells globally, 30-minute idle reaper, kill by process group, attach creates at most one PTY per id |
| Store | `src/server/lib/terminal/store.ts` | globalThis-anchored sessions map (survives `bun --hot`) |
| Inventory | `src/server/routes/terminal/sessions.ts` | `GET /api/terminal/sessions?root=&repo=` returns live shells in the active scope for adoption |
| Client hook | `src/client/hooks/workspace/terminal/index.ts` | one `terminal.id`, one `terminal.opened`, socket, attach/resize/input/restart/reattach |
| Lifecycle | `src/client/hooks/workspace/terminal/connection.ts` | connect only when panel is on screen or already opened; persist opening once |
| Panel | `src/client/components/workspace/terminal-panel/*` | ghostty-web renderer, header, key bar, quick actions, focus, scroll hold, mobile soft keyboard |

The server already models terminals by arbitrary id, so the backend can host several per
session; what is missing is a session-owned **list** of ids, a UI to switch/create/close,
and clear capacity/reaper semantics for multiple clients.

## 2. Proposed product shape

- **Tabs in the terminal panel** (desktop header strip; phone uses the existing panel tab
  pattern). Each tab has a name (default shell name or user rename), status dot from the
  session's live state, close button (kills the PTY after confirming a running process),
  plus a `+` button. Optional split view on wide desktop: two PTY ids mounted side by side
  with independent focus; not on phone.
- **New shell** picks cwd from the active workspace scope (`root`/`repo`) and shell from
  the resolved shell; it mints a new terminal id and adds a tab. `Restart` replaces the
  active tab's shell, preserving the tab position.
- **Adoption** uses the existing inventory endpoint so a second browser/tab (or cleared
  storage) can attach an existing live shell instead of spawning a new one, listed under a
  "running" group with cwd/command label. Attaching a second viewer to the same terminal id
  is already supported by the registry (`viewers` set, replay on attach).
- **Session state**: replace `terminal.id`/`terminal.opened` with a versioned list
  (`terminal.tabs: [{ id, name }]`, `terminal.activeId`, `terminal.opened`), with a
  migration reading the old keys into a one-tab list on first load. Opening behaviour:
  only the active tab's PTY connects when the panel is visible; other tabs connect lazily
  when selected (unless they are already running/attached), preserving the fix that stopped
  idle shells for visited sessions.

## 3. Server and capacity rules

- `MAX_TERMINALS = 8` is global across all sessions. With tabs, hitting the cap becomes
  more likely; the refusal must name the cap and the filter must offer the inventory list
  so the user can close an old shell instead of guessing. Consider raising the cap only
  after measuring process/RSS cost; not a silent change.
- The idle reaper's 30-minute timeout must be per **terminal id** and must not reap a shell
  that has any viewer attached (already the pattern). Closing a tab should kill the PTY
  and drop its record promptly, not wait for the sweep.
- WS protocol (`src/shared/lib/workspace/terminal/protocol.ts`) already addresses by
  terminal id; no protocol change is required beyond optional rename metadata in the client
  state.
- Security: terminal WS route is origin-checked and gated; multi-tab does not widen access
  — every socket is still authenticated and scoped by root/repo.

## 4. UI details to get right

- Header currently shows shell name and status; with tabs, the tab strip owns switching and
  the header owns the active tab's name, rename, restart/close, and a terminal picker.
- Mobile: terminal panel is a drawer; tabs must remain reachable without stealing height
  from the canvas, and the soft-keyboard focus rules (`focus-target.ts`,
  `soft-keyboard.ts`) apply only to the active terminal.
- Scrollback replay: each tab has its own ghostty instance or re-attaches on select; a
  hidden tab must not keep a second rendered canvas consuming memory if it can be avoided —
  measure whether preserving scrollback in the client requires keeping instances mounted.
- Keyboard shortcuts (`Ctrl+Shift+\` etc., if chosen) must not steal keys from the shell;
  list them in the shortcut sheet only if added.

## 5. Risks and non-goals

- **Resource use**: 8 live shells across sessions already; tabs make concurrent shells
  normal. Measure memory per ghostty instance and per PTY, and state the cap in the refusal.
- **Reconnect race**: multiple tabs connecting at once amplify the existing concurrent
  attach race, which `store.ts` already prevents per id; keep that in-flight map.
- **Non-goals**: remote shells over SSH (the SSH FS plugin owns that), persistent shell
  history beyond replay, detaching a PTY across server restarts.

## 6. Verification plan

1. Migration test: old `{terminal.id, terminal.opened}` blob becomes one tab and still
   reattaches after reload.
2. Registry tests: multiple ids per scope, cap refusal at 8, close kills process group,
   idle reaper respects viewers, two viewers on one id get replay.
3. Hook/connection tests: only active tab connects while hidden; selecting a tab connects;
   closing active selects neighbour; restart mints new id in place.
4. Live browser smoke desktop + phone: create two tabs, run a command in each, reload and
   reattach both, adopt an existing shell from inventory, close one and confirm it is gone
   from `/api/terminal/sessions`.
5. Confirm focus stays in the active terminal on tab switch and the mobile keyboard targets
   the active textarea only.

## 7. Recommendation

Build tabs first (session-owned list, lazy connect, inventory adoption, close/rename), then
optional desktop split and richer process labels. Keep the existing lifecycle and capacity
rules; make the cap visible in the UI rather than silently raising it.
