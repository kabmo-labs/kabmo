# Live workspace file watching

Research, 2026-12-16. Question: Kabmo refreshes Files, Search and Source Control after its
own writes and on a tool-call signal, but an edit from another editor, a `git pull` in a
terminal, or a build script leaves the panels stale until a manual refresh. Can Kabmo watch
active workspaces and update the UI live, without burning descriptors or spamming refreshes?

Status: **partial** — ref-counted watcher, coalescing, ignore rules and fs/git realtime republish landed; editor auto stale marker and Search auto-rerun are owed (2026-12-17).

## 1. What exists today

| Watcher | File | Scope |
|---|---|---|
| Discovery roots | `src/server/lib/omp/config/roots-watch.server.ts` | only skill/command roots; reloads live omp sessions on change |
| omp sessions | `packages/kabmo-omp/src/session-runtime/sessions-watch.server.ts` | omp session JSONL discovery for the sidebar |
| Workspace files | none | no watcher over workspace content |
| Editor external-change guard | `src/client/components/workspace/editor/ExternalChangeStrip.tsx`, `ConflictStrip.tsx`, `src/client/hooks/editor/use-disk-digest.ts` | detects a moved file when reopened/polled/saved, shows reload/keep-mine |
| Realtime topics | `src/server/lib/fs/git-status-read.ts`, `src/shared/lib/realtime/protocol.ts` | `fs:`/`git:` topics are re-snapshotted around Kabmo writes and tool calls, not arbitrary disk changes |

The roots watcher's header records a useful measurement: `fs.watch` with `recursive: true`
on macOS/Bun measured zero descriptor delta for three recursive watchers over 42 entries, so
the descriptor cliff is not a factor there. That does **not** mean watching a whole repo's
content is free: a build writing thousands of files is an event storm, and bash tool writes
already trigger their own republish path.

## 2. Proposed design

### Scope and lifecycle

- Watch **only scopes the UI is actively using**: the selected workspace root plus the
  active nested repo, and only while at least one client tab is subscribed to that scope
  (realtime hub already knows subscribers and can ref-count). No watcher for a workspace
  no tab is looking at.
- One process-wide watcher manager anchored on `globalThis` (same reason the terminal
  store is), keyed by resolved `root\0repo`, with ref-counted subscribe/unsubscribe.
- `fs.watch` with `recursive: true` where the platform supports it; fall back to
  per-directory non-recursive watchers with a bounded depth, or a low-frequency rescan
  when recursive watch is unavailable (Windows/network filesystems to be measured).

### Event processing

- **Debounce and coalesce** by path and kind into one burst (250 ms, matching the roots
  watcher's rule that a save is several events).
- **Ignore noise** at the watcher edge: `.git/objects`, `.git/index.lock`, `node_modules`,
  build caches and temporary editor siblings (`*.swp`, `~`), configurable via the same
  ignore concept already used by `git-repos.ts` / file listing. Ignored paths still refresh
  `.git` metadata only when HEAD/refs/index change, so a `git commit` from a terminal moves
  the branch UI without walking every object file.
- **Classify** the burst into a `fs-change` realtime signal on the workspace topic:
  `{ root, repo, paths, kinds }`. Existing panels decide what to re-read:
  - Files tree refreshes affected directories (not the whole tree) and keeps expansion.
  - Editor marks an open file stale using its existing digest/conflict machinery; it never
    silently replaces a dirty buffer.
  - Search re-runs the active query only if a changed path matches the query's include
    scope.
  - Git status/branch topics refresh when `.git` metadata or tracked paths moved.
- **Loop guard**: writes made through Kabmo's own fs actions already emit signals; the
  watcher debounces and deduplicates identical path sets so one write causes one refresh,
  not two.

### Cost bounds

- Cap watched roots (the roots watcher uses `MAX_WORKSPACE_ROOTS = 20`; content watch
  should be stricter, e.g. one per subscribed tab scope plus a hard cap measured in a
  benchmark).
- Cap burst size: above N paths in a window, collapse to a single "many files changed"
  signal that triggers a scoped refresh instead of per-path messages.
- Explicit teardown on route scope removal, server shutdown and `bun --hot` reload, via
  the same globalThis pattern as other long-lived registries.

## 3. Risks and non-goals

- **Event storms**: `git checkout`, `bun install`, builds. Ignore rules plus burst collapse
  must be proven on a real repo before shipping; measure event counts and main-thread work.
- **Platform differences**: recursive `fs.watch` semantics vary (macOS FSEvents, Linux
  inotify, Windows ReadDirectoryChanges). Phase 0 measures all three; unsupported platforms
  get the bounded fallback, stated in the UI rather than silently dead.
- **Hidden tabs**: watching per subscriber avoids the terminal panel's old bug of starting
  resources for views merely visited.
- **Non-goals**: remote/SSH workspaces (handled by the SSH FS plugin's own transport), file
  watchers for plugin-private storage, auto-merging external edits.

## 4. Verification plan

1. Unit tests for burst coalescing, ignore rules, `.git` ref/index classification, loop
   suppression, ref-counted subscribe/unsubscribe and teardown.
2. Temp-root integration: external `writeFile`/rename/delete under a watched root produces
   one coalesced signal; a 1 000-file burst produces one collapsed refresh.
3. Live browser smoke: open Files + Source Control, edit a file from a shell outside Kabmo,
   observe the tree marker/status update without a manual refresh; open a dirty buffer and
   confirm the external-change strip appears instead of a buffer replacement.
4. Descriptor/memory check with countOpenFileDescriptors (the repo already has this helper)
   before/after watchers open and close.
5. Confirm no watcher exists for a workspace with no subscribed tab.

## 5. Recommendation

Build a ref-counted watcher manager with structural ignore rules and a realtime
`fs-change` signal, feeding panel-level invalidation rather than full reloads. Phases:
manager + signals + Files/Git refresh first; editor stale marker and Search re-run second;
platform fallback/benchmarks last.
