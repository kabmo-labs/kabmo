# Kabmo docs

Two kinds of document live here, and the difference decides the filename.

- **[`milestones/`](milestones/)** — the record of one piece of work: what was measured, what
  was decided, what shipped, what did not. Numbered, ordered, and never renamed after the fact.
- **[`reference/`](reference/)** — a living contract that is read continuously and never
  "finishes": the plugin SDK and the built-in panel table.

[`assets/`](assets/) is the README's media (used by `README.md` and `scripts/readme-media.ts`); it
is not documentation and does not move.

## Milestones

| # | Milestone | What it delivered | Status |
|---|---|---|---|
| 01 | [Unified realtime transport](milestones/M01-realtime-transport.md) | one WebSocket per tab, per-topic subscriptions, polling and per-session SSE gone | done |
| 02 | [omp engine adoption](milestones/M02-omp-engine-adoption.md) | the RPC and settings audit from 18.8 through 18.10, and the schema it adopted | done |
| 03 | [Browser end-to-end testing](milestones/M03-e2e-testing.md) | the Playwright layer: temp-root harness, fake omp, a `data-testid` contract | partial |
| 04 | [Plugin platform](milestones/M04-plugin-platform.md) | a plugin's server half, keyed slots, storage, the test harness and the CLI | done |
| 05 | [Plugin platform, wave 2](milestones/M05-plugin-platform-wave2.md) | participant hooks (`useComposer`, `useRpc`, `useRealtime`) and four conversation slots | done |
| 06 | [Tool renderer audit](milestones/M06-tool-render-audit.md) | four tool-card defects measured at omp 18.10.3, and their fixes | done |
| 07 | [Stats plugin](milestones/M07-stats-plugin.md) | the CPU/RAM panel and the server-side sampler behind it | done |
| 08 | [Git panel](milestones/M08-git-panel.md) | merge and conflict resolution, branch rename, the branch manager, fetch and amend | done |
| 09 | [Command Runner plugin](milestones/M09-command-runner-plugin.md) | a repo's command sources as rows, run in the foreground or the background | done |
| 10 | [Packaging and shells](milestones/M10-packaging-and-shells.md) | five native shells released as artifacts; the bundled-server sidecar is not built | partial |
| 11 | [Worktree sessions](milestones/M11-worktree-sessions.md) | a chat born in its own git worktree, chosen before the first send | done |
| 12 | [CodeMirror 6 editor](milestones/M12-editor-codemirror6.md) | the hand-built code surface replaced end to end, diff view included | partial |
| 13 | [Shell transport and QR pairing](milestones/M13-shell-transport-and-qr.md) | the measured case for TLS trust and pairing between a shell and a server | partial |
| 14 | [Editor panel gaps](milestones/M14-editor-panel-gaps.md) | external-change guard, indentation, tab management, Save As, split editor | done |
| 15 | [Composer styles](milestones/M15-composer-styles.md) | five selectable composer styles, each with a desktop and a phone form | done |
| 16 | [Multi-harness research](milestones/M16-harnesses-research.md) | the measured ACP/RPC capability matrix for nine agent harnesses | done |
| 17 | [Multi-harness design](milestones/M17-harnesses-design.md) | one transport per harness: per-harness tabs, the sidebar mark, per-harness settings | done |
| 18 | [Centre terminal](milestones/M18-centre-terminal.md) | xterm versus Ghostty, measured, for a terminal beside the timeline | planned |
| 19 | [Threads, forks and orchestration](milestones/M19-threads-forks-orchestration.md) | a reference implementation measured, then the session tree, spawn, fork, child outcomes and the sidebar separation | done |
| 20 | [Cross-harness orchestration](milestones/M20-cross-harness-orchestration.md) | five references compared, then the shipped `@harness` mention grammar: default-model delegation, prompt contract, worker preamble | partial |
| 21 | [Terminal emulator migration](milestones/M21-terminal-ghostty-web-migration.md) | the right-panel terminal moved from xterm.js to ghostty-web, with the theme/scrollback workarounds and the transport fix it uncovered | partial |
| 22 | [Session MCP server](milestones/M22-session-mcp.md) | the typed control plane over the session tree: the tree-scoped agent token shipped, with the four tools and the stdio injection path specified | partial |
| 23 | [Change journal](milestones/M23-change-journal.md) | a Kabmo-owned JSONL journal for every mutation, including the `bash` writes omp never records: the writer, reader, classifier, git scan pass and tests | partial |
| 24 | [GitHub Actions viewer](milestones/M24-github-actions-viewer.md) | the Actions panel plugin — list, run drill with jobs and steps, job logs, cancel/re-run, header readout — over measured payloads and a free conditional poll | partial |
| 25 | [Kanban board](milestones/M25-kanban-plugin.md) | a board that drives work: a card is a prompt + agent + stage, `Start work` spawns the chat, stage prompts become a real system prompt, and an agent moves its own cards through MCP | done |
| 26 | [Dictation engines](milestones/M26-dictation-engines.md) | the engine seam and its settings page: explicit Indonesian/English, a 0600 key file, [OI]-compatible/Deepgram/ElevenLabs adapters, WAV, binary transport, and omp 19's local worker frame protocol | partial |
| 27 | [Saved multi-account](milestones/M27-saved-multi-account-research.md) | Codex, Claude and Antigravity accounts as isolated CLI homes, with account-bound spawn/probe/resume and a separate Accounts section in harness settings | partial |
| 28 | [Local TTS models](milestones/M28-local-tts-models-research.md) | the measured field plus the shipped `local` engine: Supertonic 3 in-process via `sherpa-onnx-node`, a model store with download/extract/probe, add-from-link, ten voices, 31 languages, and why Piper's Indonesian voice is not shippable | partial |
| 29 | [Cross-session transcript search](milestones/M29-cross-session-transcript-search.md) | FTS5 index over omp and harness transcripts, incremental cursors, grouped search API, sidebar results and jump-to-message reveal anchor — research and design only | planned |
| 30 | [Session checkpoints and restore](milestones/M30-session-checkpoints-restore.md) | restore planner/executor with dry-run/apply, conflict dialog and changed-files/diff actions | partial |
| 31 | [Live workspace file watching](milestones/M31-workspace-file-watching.md) | ref-counted workspace watcher, coalescing, ignore rules and fs/git realtime republish | partial |
| 32 | [Spending budgets and usage alerts](milestones/M32-spending-budgets-alerts.md) | budget CRUD, evaluator, rollup spend query, alert history, UI and pause check on new prompts | partial |
| 33 | [Automation API tokens and webhooks](milestones/M33-automation-api-webhooks.md) | scoped hashed API tokens, auth-gate enforcement, signed webhook outbox with retries/SSRF guards and settings UI | done |
| 34 | [Backup, restore and data portability](milestones/M34-backup-restore.md) | consistent snapshot archive, checksum/secret rules, CLI backup/restore, download/inspect routes and UI | partial |
| 35 | [Multiple terminals per session](milestones/M35-multiple-terminals.md) | session-owned terminal tabs, legacy migration, lazy connect, inventory adoption, close/rename and server forget route | partial |
| 36 | [Saved prompt snippets](milestones/M36-prompt-snippets.md) | schema, template renderer, CRUD/import-export routes and settings UI | partial |
| 37 | [Push notifications for phones and closed browsers](milestones/M37-web-push-notifications.md) | VAPID/RFC 8291 encryption, subscription API, service-worker push/deep link, ntfy channel and settings card | partial |
| 38 | [Cross-session run analytics](milestones/M38-run-analytics.md) | run rollup schema, omp transcript indexer, aggregate query/CSV route and settings panel | partial |
| 39 | [Workspace approval policies](milestones/M39-workspace-approval-policies.md) | fail-closed matcher, policy store/cache, CRUD/test routes, omp and ACP gate integration and settings UI | partial |
| 40 | [Storage overview and retention](milestones/M40-storage-retention.md) | disk/DB report, orphan-blob detection, dry-run/apply retention with audit, compaction guard, CLI and storage settings | done |
| 41 | [UI localization (Indonesian first)](milestones/M41-ui-localization.md) | message catalog, typed id catalog, locale setting, html lang, language picker, settings sidebar/modal categories | partial |
| 42 | [Prompt history surfaces](milestones/M42-prompt-history-surfaces.md) | prompt-history records/delete API, Settings category with search/copy/delete and command-palette prompt mode with `?` prefix | done |

### What still owes

| Milestone | Owed | Why it is not done |
|---|---|---|
| 03 | P5: firefox, webkit and a macOS leg | the firefox build will not launch on the author's machine, and an unverified leg must not gate `main` |
| 10 | P0–P3: a desktop shell that bundles and spawns its own server | the shells shipped as thin webview hosts first; the sidecar needs the packaged-server layout measured in that document |
| 12 | Phase 4's device run: soft keyboard, IME composition, selection handles, both mobile WebViews | a viewport emulation has none of them |
| 13 | all of it | research only: no TLS trust in any shell, no QR pairing |
| 18 | all of it | research only: no centre-stage terminal view exists |
| 20 | composer-side direct spawn, model autocomplete, roles, MCP injection, Run/fleet UI | the mention grammar and defaults shipped; the MCP half is specified in [M22](milestones/M22-session-mcp.md), the rest needs the Run work |
| 21 | the phone/WebView run, the hidden-terminal memory number, and upstream theme/scrollback/reset fixes | the renderer swap, its workarounds and the paint benchmark shipped; the device run and the upstream fixes that would delete the workarounds remain |
| 22 | `kabmo mcp serve`, ACP injection, the adapter matrix | the tree-scoped token rule shipped; the MCP server and its injection are specified, not implemented |
| 23 | the parity test on a real session, the blob prune, `apply_patch`/MCP write adapters | the writer, reader, classifier, scan pass and run separation shipped; the remaining items are listed in §10.4 |
| 24 | the shared-core extraction (P0/D1) and the run-level log archive (P7) | the plugin, its 51 tests and the browser smoke shipped; the extraction and the archive did not |
| 26 | an AudioWorklet capture path, a real-mic Indonesian accuracy run | the engine seam, settings page, adapters, gates, binary transport and omp 19's worker frame protocol shipped; whisper-base garbles Indonesian on synthetic audio (identical in-process, so the model's ceiling) |
| 27 | a real Antigravity sign-in, shared Codex/Claude config and history, a per-chat account picker | homes, env isolation, account-bound spawn/probe/resume, the separate settings panel and the server-spawned `Sign in` panel shipped; the `agy` browser login still needs two real Google accounts, and config/history sharing was left out of v1 |
| 28 | the listening run, the non-macOS addon check, a `bun --hot` reload with a live engine, and a Voice Builder JSON → `voice.bin` converter | the engine, model store, routes and settings page shipped and were smoke-tested end to end on `darwin-arm64`; the rest needs hardware this machine does not have, and a converter that is proven in format but not written |
| 29 | all of it | research and design only: no FTS index, search route or sidebar transcript results |
| 30 | the informational git-recreate hint in the restore preview | drift safety is enforced by SHA-256 comparison; the hint was left out of scope |
| 31 | editor automatic stale marker and Search auto-rerun on fs-change | watcher republishes fs/git topics and subscribed panels refresh; editor/search invalidation is not wired yet |
| 32 | quota-percent rules, OS alert delivery and pause enforcement on existing sessions | budgets evaluate rollups, record alerts and pause new prompts; the remaining three paths are not built |
| 34 | in-app restore while running and scheduled backups | backup/restore works offline through the CLI; the UI downloads and inspects, and restore is refused against a live server |
| 35 | optional desktop split view | tabs, adoption, close, rename and lazy connect shipped; split panes did not |
| 36 | composer trigger insertion | the snippet library and renderer exist; inserting from the composer is not wired |
| 37 | device/browser delivery smoke, bounded push retries, iOS specifics | RFC 8291 encryption, subscriptions, service worker and ntfy delivery shipped; retry policy and real-device proof remain |
| 38 | ACP/harness transcript coverage and derived retry/wait metrics | omp JSONL runs are indexed and queried; other harness stores are not yet parsed |
| 39 | rule-id audit logging and dialog-based policy creation | matching and gate integration shipped; decision audit metadata and the approval-dialog action are owed |
| 41 | remaining UI surfaces, server error codes and plugin locale contract | catalog, locale setting, language picker and settings shell/sidebar are localized; the rest of the UI is still English literals |

Declined, and recorded as such rather than left open: plugin-platform **P6** (component registry,
declined in M04 and re-declined in M05/W6) and the editor's **format-on-save** (M14).

## Reference

| Page | What it is |
|---|---|
| [Plugin SDK](reference/plugin-sdk.md) | the contract a panel plugin is written against: `definePluginApp`, the slots, the kit hooks, the server half, the build and the test harness |
| [Built-in panels](reference/builtin-panels.md) | every right-panel view travels one path — a registration, one merged catalog, one enablement store — and a built-in is a plugin that arrived installed |
| [Workspace packages](reference/workspace-packages.md) | the 31 packages under `packages/`, the one-prefix-one-package rule, the former-name-to-subpath map and the publish shape |

## Naming

`M<NN>-<slug>.md`, two digits, contiguous from `01`.

- **`NN` is the order the work started**, not the order it finished — so a `planned` milestone keeps
  its early number, and the table above reads chronologically even where a later one shipped first.
- **The slug carries no version and no date.** `18.8`, `2026-10-13` and the like drift the moment a
  pin moves; the header and the body carry them.
- **One milestone, one file.** Two documents that were written together but decide different things
  (M16 measures, M17 designs) stay two milestones, in order.

## Status

Every milestone states its status once, in the header block — after the title, before the first `##`
section — as exactly one line:

```
Status: **<token>** — <one clause naming what is left, or how it ended> (YYYY-MM-DD, `commit`)
```

| Token | Means |
|---|---|
| `done` | every planned item landed, or was declined with the reason recorded in the file |
| `partial` | something is still owed and is named in the clause and in "What still owes" |
| `planned` | nothing is implemented; the file is research or design only |
| `declined` | considered, measured, and not built — with the reason |
| `blocked` | owed, and blocked by something outside this repository |

`reference/` documents carry **no** status line: a contract that is over is not a contract.

`tests/docs-milestones.test.ts` enforces all of the above, plus that every `docs/…` path named from
`README.md`, `packages/**`, `.github/**`, `marketplace/**` and `docs/**` resolves. Those rules are
mechanical because the failure they prevent is silent: a renamed page left referenced from a build
script breaks nothing until a reader follows it.
