# omp 18.8 adoption plan

The Kabmo pinned `OMP_VERSION=18.3.0` in `.github/scripts/install-omp.sh` while
the installed binary was **18.8.3** (2026-10-07); the pin now matches (F9). This document records the audit
of everything between the two versions that Kabmo either gets wrong or
does not use, and the phased plan to close it.

Status: **done** — every phase closed; P4b–d and P5 were measured and deliberately not adopted, and the pin has since moved on to 18.22.0 (2026-11-17).

**Re-audited at 18.9.2 (2026-10-12)** — the pin moved on again and the schema had
drifted 9 rows; see [the re-audit section](#omp-1892-re-audit-2026-10-12) at the
end of this file. The 18.8 phases above are unchanged.

**Adopted 18.10.0 the same day** — both the RPC and the settings surface were
unchanged, but session identity was not: a session marked moved away now forks on
resume, which the registry was not prepared for. See
[the 18.10.0 section](#omp-18100-adoption-2026-10-12).

## How this audit was produced

Every claim below was measured, not read off a changelog:

- Release notes for v18.1.22 → v18.8.3 (`api.github.com/repos/can1357/oh-my-pi/releases`).
- The machine-readable wire schema shipped in the installed package
  (`@oh-my-pi/pi-coding-agent/src/modes/rpc/wire/rpc-wire.schema.json`): **67
  commands**, 31 session events, 20 notifications, 4 inbound frames.
- The settings registry in the installed bundle
  (`@oh-my-pi/pi-coding-agent/dist/cli.js`, `SETTING_TABS` from `pi-tui`):
  **537 live config keys**.
- Live RPC probes against `omp --mode rpc-ui` 18.8.3 (and, for the partial-result
  question, against a freshly installed 18.3.0 to prove it is not a regression).

## Findings

### F1 — Tool output is double-appended (bug, shipped)

`tool_execution_update.partialResult` is a **full snapshot** of the tool's output
so far, never a delta. The Kabmo appends:

```ts
// src/shared/lib/chat/omp/agent-events.ts:143-146
const prev = deps.toolResultsRef.current?.get(callId)?.output ?? '';
putToolResult(deps, callId, { output: prev + partial });   // WRONG
```

Measured on omp 18.8.3, a `bash` loop echoing `L1…L4` one line per second:

```
update 0: "L1\n"
update 1: "L1\nL2\n"     ← full snapshot
update 2: "L1\nL2\nL3\n"
```

The same probe against **18.3.0** produced identical output, so this is not a
regression introduced by the upgrade — it has always been wrong.

Consequence: a tool card that is **still running** renders interleaved text
(`"L1\nL1\nL2\nL1\nL2\nL3\n"`). `tool_execution_end` overwrites the record with
the real result, so the corruption self-heals the moment the call returns — but
every long-running command (a build, a test run, a `sleep`) is wrong for its
whole duration.

Fix: assign the snapshot instead of appending.

### F2 — Settings schema is frozen at 2026-09-18

`src/client/data/settings/omp-schema.json` was last touched by the Remix→Elysia
migration commit `77d9199` and has never been regenerated. Consequences:

- **157 live omp settings cannot be rendered at all**, including every
  `title.*`, `tui.renderSvg`, `tui.autoGraph`, `task.completionProbe`,
  `skills.*`, `ida.*`, `searxng.*`, `gc.*`, `memories.*`,
  `compaction.v2RetainedMessageBudget`, `browser.tern`, `stream.serverUrl`,
  `telemetry.otlpExportEnabled` and `auth.broker.*`.
- **12 keys Kabmo still offers are rejected by omp** — verified one by one
  with `omp config get <key>` → `Unknown setting: <key>`:

  `irc.timeoutMs`, `providers.autoThinkingModel`, `providers.imageOrder`,
  `providers.memoryModel`, `providers.tinyModel`, `providers.tts`,
  `providers.unexpectedStopModel`, `providers.webSearchExclude`,
  `providers.webSearchGeminiModel`, `providers.webSearchOrder`,
  `stt.modelName`, `tts.localModel`.

  These render an editor whose write is guaranteed to fail — a settings row that
  cannot work.
- `task.completionProbeMs` was **replaced** by the on/off `task.completionProbe`
  in 18.5.0.

Fix: generate the JSON from the installed bundle with a committed script, so the
next upgrade is one command.

### F3 — 100× avoidable transport cost

`set_event_filter` with `messageUpdates: "delta"` makes omp send
`message_update` frames carrying only the new fragment
(`assistantMessageEvent.delta`) instead of the accumulated `message` +
`assistantMessageEvent.partial` snapshot on every token.

Measured on one prompt (`Write a 300 word essay about rain.`):

| mode | bytes | frames |
|---|---|---|
| default (accumulated) | 10,908,455 | 2,217 |
| `messageUpdates: "delta"` | 107,943 | 486 |

~101× fewer bytes. The Kabmo never calls `set_event_filter` and reads the
accumulated `partial`, so it pays the full cost.

Terminal frames stay whole in delta mode (verified): `message_end`, `turn_end`
and `agent_end` still carry the complete message, so the fix is confined to the
in-flight rendering path.

### F4 — omp now implements, natively, three things Kabmo reimplemented

| Area | omp RPC | Chamber today |
|---|---|---|
| Side questions | `btw` / `btw_cancel` / `get_btw_history`, streamed as `btw_delta` + `btw_record`, works mid-turn | own child: `--resume <snapshot> --no-tools` |
| Follow-up queue | `get_state.queuedMessages`, `queue_update`, `remove_queued_message`, `promote_queued_message`, `abort_and_restore_queue` | own SQLite `queued_messages` + drain on `agent_end` |
| Steering | `steer` (interrupt the turn with a message) | `abort_and_prompt` — **cancels the turn** |

Measured: `steer` mid-turn answers `success: true`, emits
`queue_update {steering:[…]}` then `{steering:[]}` when consumed, and the model
responds to the steer inside the same run (one `agent_start`, one `agent_end`).

The Kabmo's queue row labelled **"Send Now (Steering)"** actually posts
`abort_and_prompt`, which discards the running turn. omp has had real steering
since 18.3.x.

### F5 — Unused surface (no Kabmo code path)

Verified zero references in `src/`:

`set_event_filter`, `queue_update`, `queuedMessages`, `abort_and_restore_queue`,
`remove_queued_message`, `promote_queued_message`,
`get_available_thinking_levels`, `get_session_stats`, `export_html`,
`cancel_subagent`, `steer_subagent`, `set_slow_mode`, `set_cache_warming`,
`set_ask_dialog`, `get_logout_accounts`, `predict_word`, `session_settled`,
`tool_stream_update`, `cache_warming_*`, `retry_fallback_*`,
`config_warnings_changed`, `rpc_frame_error`, `extension_error`.

Frames that arrive today fall through `default: break` in both folds.

### F6 — Provider "disconnect" does not remove the credential

`POST /api/settings/providers` `{enabled:false}` writes
`disabledProviders` in `config.yml`. The OAuth token / API key stays in the auth
store. omp exposes `get_logout_accounts` + `logout` for the real operation, and
Kabmo never calls them.

### F7 — Grouped ask dialog available

`set_ask_dialog {enabled:true}` makes omp send **one** `extension_ui_request`
with `method:"ask"` carrying every question of a call (with `multi` and
`recommended`), answered by a single `AnswersUiResponse`. Verified live: two
questions including a `multi:true` one arrived in one request.

Today Kabmo renders one dialog per question because omp's default mode
asks one at a time.

### F8 — Verified NOT broken (do not "fix")

- **TUI-only guard is correct.** All 42 names in
  `src/shared/lib/chat/composer/tui-only.ts` are still `handleTui`-only in
  18.8.3. `plan`/`goal` are deliberately absent (Kabmo's own extension
  answers them). The extracted list from 18.8.3 is exactly those 42 plus
  `goal`/`plan` — no drift.
- **`get_state.isSettled` is already used** (`run-settle.server.ts`).
- **STT audio type is correct.** The worker takes `Float32Array` at 16 kHz and
  rejects everything else; `src/server/routes/dictation/ws.ts` converts PCM16 →
  `Float32Array` before `transcribe`. The comment in `omp-stt-worker.ts` saying
  "base64" is **doc drift** in Kabmo, not a code bug.
- **`turn_end` is deliberately unhandled** — it fires for every turn of a
  multi-turn run, and `terminal-settle.ts` reads the badge from it. Not a gap.
- **`tool_stream_update` never fires** in practice on 18.8.3 for `bash` or
  `write` (measured: 0 frames on both). It is an extension-tool channel
  (`updateStreamPreview` in the TUI), not something Kabmo is missing.

### F9 — Pinned version was stale

`.github/scripts/install-omp.sh` pinned `18.3.0` while the audited version is
`18.8.3`, so the CI bot ran a build predating every RPC feature this document is
about (`steer`, `set_event_filter`, `get_state.isSettled`). **Fixed**: the pin is
now `18.8.3`.

## Phases

Each phase is independently shippable. Verification is named per phase; a phase
is done only when its verification has been run.

| # | Phase | Deliverable | Verification |
|---|---|---|---|
| P1 | Tool partial snapshot | assign, not append | unit test + live tool card |
| P2 | Settings schema | regenerated JSON + committed generator | every key accepted by `omp config get` |
| P3 | Delta transport | `set_event_filter` at attach + delta fold | byte/frame comparison, rendered answer identical |
| P4 | Native queue & steer | Send Now steers; queue read from `queue_update` | steer mid-turn observed; queue ops round-trip |
| P5 | Native /btw | RPC `btw` path | side question answered mid-turn; parent file unchanged |
| P6 | Subagent + session ops | cancel/steer subagent, session stats, live thinking levels | live subagent cancelled from the roster |
| P7 | Provider logout | credential removal beside disable | account list → logout → account gone |
| P8 | Grouped ask | one request, multi-select | two-question ask answered in one submit |
| P9 | Frames & hygiene | unknown-frame handling, version pin, AGENTS.md | typecheck + full suite + live boot |

## Phase outcomes

### P1 — tool output snapshot (shipped)

`agent-events.ts` assigned the snapshot instead of appending. Regression test in
`agent-events.test.ts`, and a replay of a real 114-frame capture confirmed the
running card never doubles.

### P2 — settings schema (shipped)

`scripts/omp-schema.mjs` + `bun run omp:schema` / `omp:schema:check`. The JSON
went from 377 entries (12 of them rejected by omp) to **404 entries, 0 rejected**,
and every key was checked against `omp config get`. `omp:schema:check` is the CI
gate.

### P3 — delta transport (shipped)

`configureChild` sends `set_event_filter {messageUpdates:"delta"}` and
`delta-accumulator.ts` rebuilds the accumulated message. Measured on one
500-word prompt: **8.4 MB / 1268 frames → 165 KB / 824 frames (51×)**. Verified
end to end through the real server path: the streamed text matched the persisted
transcript byte for byte, one row, no duplication.

### P4a — real steering (shipped)

Send Now posts `steer`, not `abort_and_prompt`. Measured: `steer` keeps one
`agent_start`/`agent_end` pair for the run; `abort_and_prompt` produced two of
each. The now-dead `interruptPendingRef` guard was removed.

### P4b–d — native queue: NOT ADOPTED (measured)

**omp's follow-up queue is in-memory and belongs to the child process.** Measured:
a `follow_up` item present in `get_state.queuedMessages` before the child was
killed was **gone after a respawn** on the same session file. The Kabmo's queue
is SQLite-backed (`queued_messages`) and therefore survives an idle reclaim, a
server restart and a second Kabmo instances — three things that happen routinely
and would silently drop a user's queued message under omp's queue. The Kabmo
also never populates omp's queue (zero `follow_up` sends), so the two are
disjoint rather than duplicated.

Adopting `remove_queued_message` / `promote_queued_message` /
`abort_and_restore_queue` would mean routing the panel's queue through a store
that loses its contents on the next child restart. The Kabmo's own per-item
queue endpoints already provide the equivalent operations durably.

What IS taken from this area is P4a: real `steer` for "Send Now".

### P5 — native /btw: NOT ADOPTED (measured)

Same finding, same reason. Measured: `get_btw_history` returned a record before
the child was killed and **`{records:[]}` after a respawn**. The Kabmo's BTW
topics live in SQLite (`btw_topics`/`btw_turns`) and survive restarts; omp's
history is per-process. The Kabmo's side child additionally resumes a
transcript COPY (`--no-tools`), which is what keeps the parent session file
untouched and lets a topic outlive any single child.

Adopting RPC `btw` would trade durable, restorable topics for ones that vanish
when the idle reaper reclaims the child.

### P6 — subagent control (shipped), session ops (not adopted)

`cancel_subagent` / `steer_subagent` are wired end to end: routes
(`sessions/subagent-control.ts`), the passthrough set, a client module, a control
strip on the subagent transcript, and a stop button on the roster row. Verified
against omp 18.8.3: `get_subagents` reports the roster id (`Sleeper`), and both
commands answered `success: true` for it.

Not adopted, with the evidence:

- **`get_session_stats`** duplicates what Kabmo already has. Measured side
  by side: `get_session_stats.tokens` = `{input: 8843, output: 25, total: 8868}`
  and `cost: 0.001482…`, while the `message_end` frame the timeline already folds
  carried `usage.totalTokens: 8868` and `usage.cost.total: 0.001482…` — the same
  numbers. Adding a second source for the footer would only create a way for the
  two to disagree.
- **`get_available_thinking_levels`** duplicates `get_state.model.thinking.efforts`
  (measured: `["low","high","max"]`), which `thinkingLevelsForMeta` already turns
  into the same ladder the command returns (`["off","low","high","max"]`). The
  Kabmo reads the live ladder from `get_state`, so the command adds a round
  trip for an identical list.

### P7 — provider logout (shipped)

`POST /api/settings/providers/logout` drives omp's `get_logout_accounts` and
`logout`; `LogoutProviderModal` lists the removable credentials and removes one;
a `sign out` button sits beside `disable`/`connect` in the auth section. The two
operations are now visibly different: `disable`/`disconnect` hide a provider and
leave the credential, `sign out` deletes it. The dialog says what survives (a
`models.yml` entry, Kabmo overlay) so the distinction is not implied.

### P8 — grouped ask (shipped)

`configureChild` sends `set_ask_dialog {enabled:true}`; the frame's `questions`
are typed on `ExtensionUiDialogRequest`; `splitAskFrames` claims the grouped
frame by question id (it carries no `title`) and places it on every question it
names; `GroupedAsk` renders all questions with one `Submit answers` and replies
with a single `{answers:[…]}`. Tests: `ask-frames-grouped.test.ts`.

### P9 — frames & hygiene (shipped)

`transport-frames.ts` folds `rpc_frame_error`, `extension_error` and
`session_settled`, and names the frames deliberately ignored. `OMP_VERSION` was
pinned to `18.8.3` by this phase (now `18.9.2` — see the re-audit section).
AGENTS.md carries the delta transport, the transport frames,
the steering rule and the generated settings schema; the STT audio doc drift
(base64 → `Float32Array`) is corrected.

## Non-goals

- No `--mode json`, ACP, or live-voice (`live_start`) support.
- No `predict_word` ghost text (Kabmo's composer has no completion surface).
- No `export_html`.
- `get_entries` / `get_tree` / `get_branch_messages` are read-only tree views the
  Kabmo has no UI for; noted, not adopted.

---

# omp 18.9.2 re-audit (2026-10-12)

The 18.8 work above was measured against **18.8.3**. The installed binary is now
**18.9.2** (published 2026-10-11T19:17Z), so the same questions were re-asked:
what moved under Kabmo, and what does the panel still not offer. Every
claim below is measured against the installed package, not read off a changelog.

## Method

- `src/modes/rpc/wire/rpc-wire.schema.json` from the installed package, diffed
  against the `v18.8.3` tag — the machine-readable contract, not prose.
- `omp config list --json` (548 keys) against Kabmo's merged schema table.
- The slash-command registry: `BUILTIN_SLASH_COMMAND_RESERVED_NAMES` +
  `lookupBuiltinSlashCommand`, classified by whether the spec carries a text-mode
  `handle`.
- `bun run omp:schema:check`, live `omp config get` per key, a live STT worker
  ping, and the upstream changelog/tags for what is still unreleased.

## Findings

### R1 — The RPC surface is UNCHANGED (nothing to adopt, nothing broken)

18.8.3 → 18.9.2 carries **the same 67 commands**: `ADDED: []`, `REMOVED: []`, and
no command's params/result/timeout changed. Every verb Kabmo depends on
(`steer`, `set_event_filter`, `set_ask_dialog`, `cancel_subagent`,
`steer_subagent`, `get_logout_accounts`, `logout`, `get_subagents`) is present
with an identical signature.

Two shape changes exist and both are additive:

- `SessionState.queuedMessages` gained `liveSteered: number` (default `0`) — the
  count of leading `steering` entries already sent into the streaming response,
  which `remove_queued_message` cannot reach. The Kabmo never reads omp's queue
  (P4b–d, below), so it is inert here.
- `QueueUpdateEvent` gained the same field, for the same reason.

The frame names Kabmo folds (`session_settled`, `rpc_frame_error`,
`extension_error`) all still exist.

### R2 — The settings schema had drifted 9 rows (fixed)

`src/client/data/settings/omp-schema.json` was generated against 18.8.3 and had
gone stale. Regenerated: **404 → 413 entries**, header `10 tabs / 537 settings` →
`10 tabs / 548 settings`, 0 removed. The 9 additions:

`bash.gitGuard`, `composer.predictions`, `contextFiles.extra`,
`retry.fallbackOn`, `speech.speed`, `terminal.programStatus`, `tts.localSpeed`,
`worktree.onStart`, `worktree.onExit`.

Seven existing entries changed **description text only** (`ask.timeout`,
`claudeResets.autoRedeem`, `codexResets.autoRedeem`, `title.icons`, `tools.xdev`,
`tui.autoGraph`, `tui.vimModeDisplay`) — no type, default or enum value moved.

Verified against the live binary rather than the file: `omp config list --json`
reports 548 keys, and of Kabmo's 435 merged entries **0 are rejected**. The
12 keys that used to be rejected (`stt.modelName`, `providers.tts`, …) are still
absent from omp's registry, so the generator does not pull them back.

### R3 — The schema gate was documented but not wired (fixed)

AGENTS.md described `bun run omp:schema:check` as "a CI failure rather than a
shipped panel", but no workflow called it — it existed only as a `package.json`
script, which is why R2 could sit stale. It is now a `schema` job in
`ci.yml`, separate from `gates` because the generator imports the INSTALLED
`@oh-my-pi/pi-coding-agent`, which this repo does not depend on and a cold Bun
global install would otherwise put in front of every other gate.

### R4 — The version pin had drifted a second time (fixed)

`install-omp.sh` pinned `18.8.3` — the F9 failure repeating one minor later: the
CI bot ran a build two versions behind the audited one. Bumped to `18.9.2`, and
the schema job deliberately reads that one pin rather than restating a version,
so the two cannot disagree about which omp generated the table.

### R5 — Verified still correct at 18.9.2 (do not "fix")

- **TUI-only command guard.** The Kabmo's 42-name list is an exact match for
  18.9.2's TUI-only set (44 names; `plan`/`goal` are Kabmo-owned and
  deliberately absent). 0 unguarded, 0 stale.
- **STT worker transport.** `omp __omp_worker_stt` still answers on the Bun IPC
  channel with `serialization: "advanced"` and `stdin`/`stdout` ignored — ping →
  `{"type":"pong"}` verified live. The 18.9.x IPC work is a Rust transport for
  omp's OWN internal endpoints (daemon broker, LSP mux, IDA, predict, stream,
  collab, local model workers); it does not replace the STT worker channel.
- **STT model keys.** Still exactly `whisper-base`, `whisper-small`,
  `whisper-large-v3-turbo`, `parakeet-tdt-0.6b-v3`; omp's own default is still
  the English-European-only Parakeet, so Kabmo's `whisper-base` default
  remains the right call.
- **`omp usage --json` / `omp plugin list --json` / `omp skill list --json`.**
  Same shapes; `usage` gained only a `reset` subcommand.
- **Session title slot.** Still 256 bytes, same entry type, on both sides.
- **Schema extras.** All 15 Kabmo-documented keys still answer `omp config get`.
- **`PI_NO_TITLE` gate.** Still set by `--mode rpc-ui` and still gates only the
  two automatic title paths, so Kabmo's own `/rename` remains the way a
  session gets named.

### R6 — `title.icons` changes what a generated title looks like (not a bug)

18.9.0 added **title cards**: `title.icons` (default `nf+emoji`) heads a
generated or `/rename`d title with an icon and a short code — `formatCardTitle`
emits `🧪 FLAKY: Fix flaky park tests`. This reaches Kabmo, because the
Kabmo names sessions by sending `/rename` to the child and then reads the
resulting name back.

It is **not** handled specially and does not need to be: `sessionTitleFor`
returns `session.name` verbatim (first character upper-cased), so a card title
renders as the card title — which is what omp's own TUI shows. There is nothing
to strip; the prefix is part of the name omp persisted. Worth knowing rather
than fixing: a user who prefers plain names sets `title.icons: boring` in
Settings → Appearance, and the row is now present in the panel because of R2.

### R7 — 18.10.0 is tagged but NOT published (do not pin yet)

`v18.10.0` was tagged 2026-10-12 and its changelog is written, but npm `latest`
is still `18.9.2` and there is no `18.10.0` on the registry. It brings
`omp session pack|unpack|moved`, `omp auth export|import`, and the native local
IPC transport — whose Windows note is the one operational caveat ("daemons
started by an older omp are not reused"). Its RPC wire schema is **identical to
18.9.2's** (67 commands, 0 added, 0 removed, 0 defs changed), so Kabmo
needs no code change for it. Re-audit when it lands on npm; do not pin a
tag-only release.

## Re-audit outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R1 | RPC surface unchanged | none needed | wire-schema diff, 67/67 |
| R2 | schema 9 rows stale | regenerated + committed | `omp:schema:check`, 0 keys rejected of 435 |
| R3 | gate documented, not wired | `schema` job in `ci.yml` | fails on a perturbed file, passes restored |
| R4 | pin 2 minors behind | `OMP_VERSION=18.9.2` | 3 stub-omp scenarios (match / stale / override) |
| R5 | six surfaces still correct | none needed | live ping, key sets, slot size, `config list` |
| R6 | title cards reach the UI | documented, no code | `title.icons` row present; name passes through |
| R7 | 18.10.0 tagged, unpublished | wait | npm `latest` = 18.9.2 |

---

# omp 18.10.0 adoption (2026-10-12)

18.10.0 landed on npm the same day it was tagged (published
2026-10-12T01:25Z, `latest`), so the wait R7 prescribed ended within hours and
the install was moved to it. Everything below is measured against the installed
18.10.0.

## Method

- `rpc-wire.schema.json` from the installed package, diffed against the `v18.9.2`
  tag — the machine-readable contract, not prose.
- `orderedSettings()` from the installed package, generated into a temp file and
  compared entry by entry with the committed schema.
- A real `--mode rpc-ui` child: `ready` → `get_state`, then the attach sequence.
- The slash-command registry, classified by whether a spec carries a text-mode
  `handle`.
- Live CLI probes: `omp usage|plugin|skill|config … --json`, `omp --help`,
  `omp session|auth --help`.
- The real spawn path, twice, against one session file — the measurement that
  found R10.

## Findings

### R8 — Both surfaces are UNCHANGED (nothing to adopt, nothing broken)

- **RPC wire schema: identical.** 67 commands, 283 definitions, `ADDED: []`,
  `REMOVED: []`, 0 command signatures changed, 0 definitions changed.
- **Settings registry: identical.** `orderedSettings()` at 18.10.0 produces the
  same `10 tabs / 548 settings` and the same 413 panel entries; a regeneration
  diff shows 0 added, 0 removed, 0 changed and identical tabs. `omp:schema:check`
  therefore passed against the 18.9.2-generated file with no regeneration —
  which is the strongest form of "the schema did not move".

The frames Kabmo folds (`session_settled`, `rpc_frame_error`,
`extension_error`) and the RPC verbs it drives (`steer`, `set_event_filter`,
`set_ask_dialog`, `cancel_subagent`, `steer_subagent`, `get_logout_accounts`,
`logout`) are all unchanged.

### R9 — Verified still correct at 18.10.0 (do not "fix")

- **STT worker transport.** `omp __omp_worker_stt` still answers `pong` on the
  Bun IPC channel with `serialization: "advanced"` and `stdin`/`stdout` ignored.
  The 18.10.0 native-IPC work replaced omp's OWN internal endpoints (daemon
  broker, LSP mux, IDA hosts, predict, `omp stream`, Collab discovery, local model
  workers) — it did not touch this channel, which is spawned by the parent with
  an inherited IPC handle.
- **STT model keys.** Still exactly `whisper-base`, `whisper-small`,
  `whisper-large-v3-turbo`, `parakeet-tdt-0.6b-v3`; omp's default is still the
  European-only Parakeet, so Kabmo's `whisper-base` default stands.
- **TUI-only command guard.** 44 TUI-only names at 18.10.0, and Kabmo's
  42-name list is an exact match (`plan`/`goal` are Kabmo-owned). 0 unguarded,
  0 stale.
- **Every CLI surface Kabmo shells out to.** `omp usage --json`,
  `omp plugin list --json`, `omp skill list . --json` and `omp config list --json`
  all exit 0 with the same shapes (548 config keys, 413 with a `ui` block).
- **Every flag Kabmo passes to a child.** `--mode --cwd --resume
  --no-session --no-lsp --no-title --no-tools --approval-mode --model --thinking`
  are all still accepted.
- **Session title slot.** Still 256 bytes, same entry type.
- **The new CLI verbs are additive.** `omp session pack|unpack|moved` and
  `omp auth export|import` exist and change nothing Kabmo calls.

### R10 — A forked resume was re-spawned (bug, fixed)

**This is the one real finding, and it is new in 18.10.0.**

`omp session moved` (and any `departed` transfer marker) makes omp FORK a session
on resume instead of continuing it: the child answers a fresh `sessionId` and
writes the conversation to a fresh file under a fresh id. Verified against a real
18.10.0 child — resuming a departed file answered
`01a12dc0-8f6b-…` and a file under `--private-tmp-ompfork--/`, in a different
directory from the one resumed.

The Kabmo's registry was keyed on the id the CALLER holds (the URL's session
id), and `startRpcSession`'s lookup therefore MISSED on the very next message:
the send re-resolved the ORIGINAL file and spawned a second child, which forked
again. Measured on the real spawn path (`startRpcSession` twice, and again
through the route-level lookup): **two sends on one session file produced two
children with two different ids**, each with its own fork file — a chain of
forks, a sidebar row each, and nothing on screen to explain the duplication. The
split is silent in a second way too: the client keeps posting to the id in its
URL, so the frames of the second child never reach the tab that started it.

Fix: `registerSpawnedSession` (`src/server/lib/omp/rpc/session-registration.ts`)
registers the wrapper under the reported id AND, when they differ, under the id
the caller asked for — and removes both on destroy, so a dead child cannot answer
for the requested id. The spawn path also emits `session-attached` for the
requested id, so a subscribed tab re-snapshots instead of holding the pre-spawn
`running:false`. `realSessionId` now reports the child's OWN id on a registry
hit (it reported the requested id, which is the alias, not the session).

Pinned by `forked-resume.test.ts`, which drives the REAL spawn path against a
scripted child (`test-support/fake-omp-fork.ts`) that answers a forked identity —
the only way the two ids can differ. Verified both directions: with the fix, two
sends produce ONE child; with the pre-fix bookkeeping restored, the same test
fails with 2.

### R11 — `session-transfer` transcript entries render as a notice (no action)

18.10.0 writes a visible, model-facing `custom_message` with
`customType: "session-transfer"` when a session arrives, departs or is forked.
The Kabmo's notice mapper carries any unrecognised `customType` through as a
`notice` row with its `noticeSource` — verified by loading a session file built
to 18.10.0's exact shape: the marker rendered as a notice row with
`source: session-transfer`, and the surrounding turns were unaffected. No branch
is needed; the generic path is correct here because the entry IS a notice.

## 18.10.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R8 | RPC + settings identical | none needed | wire diff 67/67, schema diff 0/0 |
| R9 | eight surfaces still correct | none needed | live ping, key sets, flags, slot size, CLI probes |
| R10 | forked resume re-spawned | `registerSpawnedSession` + alias signal | `forked-resume.test.ts` 1 child; fails with 2 pre-fix |
| R11 | transfer markers | none needed | real reader: notice + `noticeSource` |

---

# omp 18.11.0 adoption (2026-10-15)

The pin sat at **18.10.3** while **18.11.0** was installed and published
(2026-10-14T22:10Z, npm `latest`). That is the F9/R4 failure repeating a third
time, and this round it had a live consequence: two rows the committed schema
still offered had been **removed upstream in 18.10.4**, so `omp config set` on
them exited 1 with `Unknown setting` — and the CI schema gate could not see it,
because the gate installs the PIN and the pin was behind.

## Method

- `rpc-wire.schema.json` from the installed 18.11.0, diffed against the
  `v18.10.3`, `v18.10.0` and `v18.8.3` tags (downloaded from the registry).
- `orderedSettings()` from the installed package, generated into a temp file and
  compared entry by entry with the committed schema.
- `omp config list --json` (550 keys) against Kabmo's merged table.
- `STT_MODELS` / `MODEL_ROLE_IDS` / `session-entries.ts` from the installed
  package.
- Live probes: `omp config set/get/reset`, `omp usage reset [--json]`,
  `omp --mode rpc-ui --restore`, `omp __omp_worker_stt` frames.

## Findings

### R12 — Two settings the panel offered no longer exist (fixed)

`providers.openai-codex.codeMode` and `.codeModeDirectTools` were **removed in
18.10.4** ("Removed Codex Code Mode…"). The committed schema was generated from
18.10.3 and still carried both, so the Providers → Services group rendered two
editors whose every write was guaranteed to fail.

Measured:

```
$ omp config set providers.openai-codex.codeMode off
Unknown setting: providers.openai-codex.codeMode

Run 'omp config list' to see available keys
(exit 1)
```

`omp config get` and `omp config reset` fail the same way. Regenerated:
**414 → 412 entries**, 0 added, plus three description-only updates
(`contextPromotion.enabled`, `retry.modelFallback`, `task.structured`).

Of the 550 live keys, 138 have no `ui` block and are therefore deliberately not
carried (matching upstream's own panel); **0** ui-bearing settings were missing.
So the drift was exactly these two zombie rows.

### R13 — The failure sentence was thrown away (fixed)

`config-cli.ts` captured `stderr: 'pipe'` and never read it, throwing
`omp config failed: exited with code 1`. omp writes the reason to **stderr**, so
a stale key, a bad value and a timeout all arrived as the same string — and the
panel rendered all three as a bare `save failed` badge, because
`applyWriteResult` kept only a boolean.

`plugin-cli.ts` already did this right (both streams, `pluginCliError` prefers
stderr); the config bridge is now the same shape, with one deliberate
difference: it reads the **FIRST** non-empty line, not the last, because omp
puts the reason first and a generic hint after it.

```
$ omp config set stt.enabled notabool
Error: Invalid boolean value: notabool. Use true/false, yes/no, on/off, or 1/0
```

That sentence now reaches the row (the badge plus the message under it).
Pinned by `config-cli.test.ts` against a stub `omp`.

### R14 — `nemotron-streaming-en-0.6b` was unreachable (fixed)

18.11.0 added a fifth STT model. The Kabmo's `SttModelKey` union held four, and
`isSttModelKey` gates the worker call — so the key could not be selected at all
(the worker would have answered `Unknown stt model` anyway). Added.

It is the one key omp decodes through an ONLINE recognizer, but that is omp's
own streaming path (`stream_start`/`stream_audio`/`stream_stop`), which the
Kabmo does not drive — its socket sends one utterance per `transcribe` call.
`decodeSegment` handles the online model on the batch path too (feeds the
utterance plus a terminal padding frame), so no transport change was needed; the
label says "live in omp TUI" so the difference is stated rather than implied.

### R15 — `stt.language` was unreachable AND unused (fixed)

Upstream declares `stt.language` (default `"en"`) with **no `ui` block**, so its
own panel hides it — while its own dictation reads it. The Kabmo drove the
same worker and passed **no language at all**, leaving every decode
auto-detecting: the setting that decides whether a non-English utterance
transcribes correctly was reachable from neither surface.

Two halves: a Kabmo-documented row in `schema-extras.ts`, and
`language.server.ts` resolving the value (60 s cache, dropped by the config
write route) which the dictation socket uses when the client sends none. The
worker applies `language` only for a non-`englishOnly` model, which is exactly
the multilingual tiers Kabmo defaults to.

### R16 — Six of omp's fifteen model roles were unreachable (fixed)

`MODEL_ROLE_IDS` is `default smol slow vision plan commit tiny memory task
advisor image web speech dictation judge`; `RoleEditor` offered 9. `memory`,
`image`, `web`, `speech`, `dictation` and `judge` could not be set from the
console even though `omp config set`/`modelRoles` accept them. `dictation` is
the one with a feature behind it (it is how a local STT model is chosen).

The editor now lists all 15, split by omp's own sections — the first ten accept
a chat model, the last five a model of that kind only, which is information the
user needs (a chat model in `judge` is silently unusable). Pinned by
`RoleEditor.test.ts`, which asserts the full role set against omp's list.

### R17 — Saved rate-limit resets had no surface (feature)

18.9.0 added `omp usage reset` (list stored Codex/Claude reset credits, spend
one) plus expiry warnings. The Kabmo's Usage surfaces showed quota windows and
balances only, so a saved reset could be seen nowhere and spent nowhere.

New: `reset.server.ts` (both halves are omp's own command), route
`/api/settings/usage/reset` (GET list, POST spend), and `SavedResetsSection`
rendered in **both** Usage surfaces. Three rules carried from omp's own
behaviour: a row without a `credentialId` is dropped (the target grammar is
`<provider>/<credential id>`, so its button could never work); a failed LIST is
reported rather than answered as an empty list (omp exits 1 for "no accounts"
AND for a real failure, and the two look identical on screen); and a spend
refusal keeps omp's sentence, because `already_redeemed` and `nothing_to_reset`
are outcomes the user acts on differently.

Verified end to end against a booted server with a stub `omp`: the list parsed,
a spend returned omp's sentence, a malformed target answered 400, a wrong verb
405, and a failing stub reported its own message in `error` rather than an empty
list.

### R18 — `--restore` is interactive-only (no action possible)

18.10.0 added `omp --restore <session>`: resume, then continue what the last
process left unfinished (the interrupted turn and its subagents). It is **not
reachable from Kabmo** — measured:

```
$ omp --mode rpc-ui --restore /tmp/s/t.jsonl
Error: --restore requires an interactive terminal (not --print or --mode).
```

`main.ts` wires `restoreSession` only inside the `isInteractive` branch; both
RPC modes are excluded. The Kabmo spawns `--mode rpc-ui`, so this is not a gap
that can be closed from here — recorded so it is not "fixed" later.

### R19 — The approval flow now diverges from omp (documented, not changed)

18.10.4 changed the approval prompt to replace the composer; 18.11.0 went
further — **sending a message while an approval is pending DENIES the call and
steers the turn with that message**, so the agent learns why. (`denyingSteering`
exists in 18.11.0 and in neither 18.10.3 nor 18.8.3.)

The Kabmo does the opposite, deliberately and for a measured reason: a pending
dialog parks omp's whole RPC command loop, so `abort`/`abort_and_prompt` are
refused up front (`refuseWhenBlockedOnDialog`, 409 `session_blocked_on_dialog`)
instead of hanging the request, and the dialog is a modal that covers the
composer. Both are correct for their transport; the divergence is recorded so a
future reader does not "align" them by removing the refusal and reintroducing the
hang.

### R20 — Verified still correct at 18.11.0 (do not "fix")

- **RPC wire schema: UNCHANGED since 18.8.3.** 67 commands, `ADDED: []`,
  `REMOVED: []`, 0 command signatures changed. Event unions identical: 31 agent
  events, 20 notifications, 4 inbound frames. `ExtensionUiRequest` still has its
  12 variants. Four defs changed across the whole range and all are inert here:
  `CompactionResult.providerReplayThroughEntryId` (Kabmo reads only
  `summary`/`tokensBefore`), `QueueUpdateEvent`/`QueuedMessagesState.liveSteered`
  and `SessionState.queuedMessages` (Kabmo does not adopt omp's queue —
  P4b–d).
- **TUI-only guard: still exact.** omp has 44 TUI-only names; Kabmo lists
  42, and the two absent are `plan`/`goal`, which Kabmo owns through its
  extension.
- **Builtin tools: identical.** 30 + 3 hidden, unchanged 18.8.3 → 18.11.0.
  `tern-media.ts` is new but is a `read.ts` helper, not a tool.
- **The `runtime` session-entry field is new and harmless.** 18.11.0 stamps
  every entry with the writing build (`{version, commit?, branch?, diff?,
  label?}`); Kabmo's parser ignores unknown fields, and no surface displays
  it.
- **Chamber schema extras: 0 rejected.** All 15 documented keys answer
  `omp config get`; the merged table's only rejections were the two R12 rows.
- **STT worker transport.** `omp __omp_worker_stt` still exists
  (`src/cli.ts`); `transcribe`/`download`/`ping` unchanged. The streaming frames
  are new and unused.

## 18.11.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R12 | 2 rows removed upstream, still offered | regenerated schema (414 → 412) | `omp:schema:check` passes; live `config set` refuses them |
| R13 | stderr dropped, reason lost | `config-cli.ts` reads both streams; first line wins | `config-cli.test.ts` (stub omp), 9 tests |
| R14 | 5th STT key unreachable | added to `STT_MODELS` | `models.test.ts` asserts the key set against omp's |
| R15 | `stt.language` hidden AND unused | schema row + `language.server.ts` + socket default | `language.server.test.ts` (stub omp), 5 tests |
| R16 | 9 of 15 roles editable | `RoleEditor` lists all 15, sectioned | `RoleEditor.test.ts`, 4 tests |
| R17 | saved resets had no surface | `reset.server.ts` + route + section in both panels | `reset.server.test.ts` (11) + live HTTP smoke |
| R18 | `--restore` unreachable | none possible — interactive-only | `omp --mode rpc-ui --restore` exits 1 |
| R19 | approval flow diverges | documented, not changed | 18.11.0 `denyingSteering`; Kabmo 409 by design |
| R20 | wire/tools/guard unchanged | none needed | wire diff 67/67, role diff 0, tool diff 0 |

# omp 18.13.0 adoption (2026-10-27)

The installed pin moved **18.12.6 → 18.13.0** (`omp/18.13.0`). Nothing in this
repository declares an omp version — a session child is the globally installed
binary and the committed settings schema is GENERATED from it — so a bump is
three things: regenerate the schema, re-read what the release changed, and adopt
whatever of it reaches a Kabmo surface.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.12.6` into a temp tree, then a
  file-by-file diff against the installed 18.13.0 (`src/modes/rpc`,
  `src/session`, `src/tools`, `src/async`, `src/config`, `src/cli`).
- `rpc-wire.schema.json` from both versions, compared for command names, event
  names and per-definition payloads (283 defs each).
- `bun run omp:schema` + `omp:schema:check`, then every merged row probed
  against `omp config list --json` (562 live keys).
- `.github/scripts/install-omp.sh` — the PIN the schema gate installs — bumped
  and re-run (`omp 18.13.0 already installed`, exit 0).
- `MODEL_ROLES`, `BUILTIN_TOOL_NAMES`, `models-config-schema-bundle.ts` read from
  both trees.
- Live: a MOCK console on a temp data dir, the demo session rendered in
  Chromium.

## Findings

### R21 — The committed schema AND the CI pin were a release behind (fixed)

18.13.0 adds one setting row — `async.printWake` (tools / Execution, "Wake Print
Mode on Job Results") — and rewrites the `power.sleepPrevention` copy to say the
machine is kept awake only while a turn runs. `bun run omp:schema` moved the file
**419 → 420 entries** (`10 tabs / 562 settings`) and the gate passes;
**0 of the 436 merged keys** (420 rows + 16 Kabmo extras) are rejected by
`omp config list --json`.

A stale schema is not cosmetic here: the panel offers what the JSON lists, so the
new row would simply not exist until the file was regenerated.

**The pin moved with it** (`.github/scripts/install-omp.sh`, `OMP_VERSION`
`18.12.6` → `18.13.0`), because the `Settings schema` job installs that pin and
regenerates from it. Bumping one without the other is the drift this repo has
already paid for twice: a schema from a newer omp than the pin is reported stale
by CI, and a pin left ahead of the schema hides rows `omp config set` then
refuses. The script's own comment block records this release's delta, next to the
18.12.6 paragraph.

### R22 — `session.warnCost` / `session.maxCost` are new and correctly have NO row (no action)

18.13.0 adds `--warn-cost` / `--max-cost` (and `session.warnCost` /
`session.maxCost`). They are registered **without a `ui` block**, so omp's own
panel does not offer them either, and the generator deliberately carries only
rows upstream renders. A run that reaches the cap answers `prompt_error` with
`code: "cost_cap"` and a self-explaining message ("Cost cap reached: this
session spent $X of its $Y cap (--max-cost / session.maxCost), so the next model
request was not sent."), and Kabmo's `prompt_error` branch already renders
`errorMessage` — so the code needs no mapping. Recorded so a later reader does
not add two rows upstream hides, or invent a `cost_cap` branch that says the same
sentence twice.

### R23 — `wait` / `proc://` gained running-task telemetry (adopted)

`snapshotJobs` now copies `requests`, `cost`, `contextTokens`, `contextWindow`
and (already present, never read here) `stage` out of a task's progress record
into the job snapshot — the numbers behind omp's own row
`… · 90 req · $18.40 · ctx 160K/1M · stage: implementing`. Kabmo's `WaitJob` and
`ProcJob` parsers dropped all of them (they were not on the wire when the panels
were written), so a `wait` or `read proc://` card showed the model and the clock
and **nothing about what a running subagent was spending**.

`src/shared/lib/omp/session/job-progress.ts` is the one formatter both cards
read. Two rules are load-bearing:

- **The fields and their order are omp's; the token rounding is Kabmo's own**
  (`formatCompactTokens` → `163.8K`/`1.0M`, not omp's `164K`/`1M`). Every other
  token label in this console — the context ring, the usage bars — reads that
  way, and a job row that disagreed with the ring beside it would look like a
  second measurement. The cost cutoff IS omp's (`<$0.01` below half a cent).
- **Gated on `status === 'running'`**, for the same reason omp gates its own
  suffix: a stored snapshot must never paint a live counter over a row that has
  already finished.

The wait row keeps its own percent chip, so its line omits the estimate; the
proc row has no chip and carries `~55%`. Verified in Chromium against the demo
session: expanding the card renders
`90 req · $18.40 · ctx 163.8K/1.0M · ~55% · stage: implementing`.

### R24 — The RPC wire is unchanged except three additive definitions (no action)

**67 commands, `ADDED: []`, `REMOVED: []`, 0 command signatures changed**; no
session event was added or removed, and `ExtensionUiRequest` keeps its variants.
Three `$defs` moved, and none of them needs code here:

- `SessionStats.editRejections` — failed edits by `errorKind`. Kabmo never reads
  session stats; the edit card already renders the refusal the tool returned.
- `PromptError.code` — the `cost_cap` code above.
- `BtwHistoryTurn` / `BtwHistoryRecord` — the records gain `images` and lose
  `title` **on the wire** (`RpcBtwHistoryRecord` is `Omit<…, 'title'>`). Kabmo
  implements `/btw` itself over its own tables with a `--resume --no-tools`
  child, never omp's RPC BTW commands, so neither half reaches it.

### R25 — Verified still correct at 18.13.0 (do not "fix")

- **`MODEL_ROLES`: identical.** 16 roles, same labels, same sections, same
  `accepts` predicates. The role table's `18.12.6` references stay as the date
  they were measured.
- **`BUILTIN_TOOL_NAMES`: identical.** Same set, byte-for-byte. The only new file
  under `src/tools` is `browser/relay/extension-files.ts`, a relay helper.
- **The result shapes Kabmo parses are unchanged or additive.** `bash.details.
  service` keeps its shape — service mode now IGNORES `async`/`timeout` with a
  notice instead of throwing, which only turns a refusal into a started service;
  `proc.details` and `wait.details` are unchanged apart from R23.
- **`omp plugin upgrade <id>` still accepts a qualified marketplace id**, and now
  also resolves a bare package-plugin name. That is a fix for this panel, which
  already passes the qualified id.
- **A user's `compat` block survives Kabmo's models.yml writes.** Update/backfill
  touch only `name`/`reasoning`/`input`/`contextWindow`/`maxTokens`/`cost`, so the
  new `compat.requiresThinkingPresence` is neither dropped nor fabricated.

### R26 — Read paths and TUI-only additions (no action)

- **`read` of HEIC/HEIF/AVIF now returns an image**, decoded through ffmpeg 8.1+
  into `image/jpeg`. Kabmo already serves and renders `image/jpeg` (blob magic
  bytes and the extension table both know it), so nothing is needed; on a machine
  without that ffmpeg omp answers "convert it to PNG or JPEG…", which the card
  renders as text.
- **`--no-context-files`, `omp -p --wait-async`, `/local` (`app.local.open`),
  `grep` path exclusions (`!vendor`), and `compat.requiresThinkingPresence`** are
  CLI/TUI/model-file surfaces. Kabmo spawns `--mode rpc-ui` without those flags,
  does not pass grep paths, and owns only the models.yml keys R25 lists.
- **A turn that ends with background jobs still running** now says so in omp's
  TUI working row. That is a TUI rendering change; the RPC frames Kabmo folds
  (`agent_end` / `session_settled`) are the same pair as before.

## 18.13.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R21 | schema + CI pin a release behind | regenerated (419 → 420 rows) and `OMP_VERSION` 18.12.6 → 18.13.0 | `omp:schema:check` passes; 0/436 merged keys rejected; script exits 0 reporting 18.13.0 |
| R22 | cost settings have no `ui` upstream | none — documented | `omp config list --json` carries both; panel mirrors upstream |
| R23 | job telemetry dropped by the panels | `job-progress.ts` + both parsers + both rows | `job-progress.test.ts` (9), parser tests, both panel tests, Chromium |
| R24 | wire unchanged, 3 additive defs | none needed | 67/67 commands, 0 event changes |
| R25 | roles/tools/models writing unaffected | none needed | role diff 0, tool-name diff 0 |
| R26 | read paths / TUI-only surfaces | none needed | HEIC decodes to `image/jpeg`; flags unused here |

# omp 18.13.1 adoption (2026-10-27)

The installed pin moved **18.13.0 → 18.13.1** (`omp/18.13.1`). The same three
things a bump is: regenerate the schema, re-read what the release changed, and
adopt whatever of it reaches a Kabmo surface.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.13.0` and `@18.13.1` into a temp tree,
  then a file-by-file diff of both `src/` trees (36 differing paths) and of the
  shipped `dist/` artifacts.
- `rpc-wire.schema.json` from both versions, compared whole: **67 commands, 283
  definitions, byte-identical**.
- `bun run omp:schema` + `omp:schema:check`, then every merged row probed
  against `omp config list --json` (563 live keys).
- `.github/scripts/install-omp.sh` — the PIN the schema gate installs — bumped
  and re-run (`omp 18.13.1 already installed`, exit 0).
- `MODEL_ROLES`, `BUILTIN_TOOL_NAMES`, `models-config-schema-bundle.ts` read from
  both trees.
- omp's OWN approval resolver, driven directly from the installed package
  (`src/tools/approval.ts`) to measure what a restricted folder does in each
  approval mode, and what frame it produces over RPC.

## Findings

### R27 — The committed schema AND the CI pin were a release behind (fixed)

18.13.1 adds one setting row — `tools.restrictedFolders` (interaction /
Approvals, "Restricted Folders") — and nothing else. `bun run omp:schema` moved
the file **420 → 421 entries** (`10 tabs / 563 settings`) and the gate passes;
**0 of the 437 merged keys** (421 rows + 16 Kabmo extras) are rejected by
`omp config list --json`.

**The pin moved with it** (`.github/scripts/install-omp.sh`, `OMP_VERSION`
`18.13.0` → `18.13.1`), because the `Settings schema` job installs that pin and
regenerates from it.

The row's upstream condition is `restrictedFoldersNotProject` — the editor
writes the global layer, so a project-supplied list hides the row. This panel
has no provenance to test that with (`omp config list --json` carries the
effective value and no layer), so the condition degrades to VISIBLE, exactly as
`contextFiles.extra`'s already does. The row is therefore always offered, and
writing it always writes the global layer.

### R28 — `tools.restrictedFolders` asks in EVERY approval mode (adopted)

The folders on that list ask for an explicit approval whatever the mode —
`yolo` included — and no remembered grant, session approval, or ACP "Always
allow" covers it. Measured against omp's own resolver:

| mode | a call inside a restricted folder | a call outside it |
|---|---|---|
| `always-ask` | `prompt` (source `restriction`) | — |
| `write` | `prompt` (source `restriction`) | — |
| `yolo` | `prompt` (source `restriction`) | `allow` (source `mode`) |

A restricted call carries `override: true` and source `restriction`, so
`sessionApprovalScope` returns `undefined` for it: there is NO session-grant
option, and the choices are exactly `["Approve", "Deny"]`.

Three consequences reach a Kabmo surface, and each is fixed here:

- **The gate was routed to an `ask` question's card.** Over RPC the gate is a
  `select` frame — omp's RPC UI context has no `approve` member, so
  `requestApproval` falls back to its `select` branch — and its title names no
  question. The routing that claims a `select` by title therefore fell through
  to the "last ask spoke" walk and landed the gate on an unrelated QUESTION's
  card, where "Approve"/"Deny" rendered as that question's answer options and
  the answer was posted to the wrong tool call. Reproduced against the real
  frame shape: the card claimed `["f1", "g1"]` — the question AND the gate.
- **The thing being approved was invisible.** omp sends the whole prompt as
  the frame's TITLE, newline-separated (`Allow tool: read` / `Reason: …` /
  `Path: …`), and the dialog's header renders a title with `truncate` — one
  line. The reason and the path were clipped out of the only element that
  could show them, so the gate read "Allow tool: read" over a path the user
  never saw.
- **The free-text field could only deny.** The dialog's "Other — type your own
  answer" field is an `ask` question's escape hatch; on a gate omp's answer
  parser reads any string that is not one of its labels as a DENY. Measured:
  `"Approve"` → allow, `"yes please"` → deny. So the field was a way to refuse
  the call by typing near-miss text, and never a way to approve it.

### R29 — The RPC wire, the roles and the tool set are unchanged (no action)

**67 commands, 283 definitions, the whole `rpc-wire.schema.json` byte-identical
** to 18.13.0. `MODEL_ROLES`, `BUILTIN_TOOL_NAMES` and
`models-config-schema-bundle.ts` are identical too, and `omp usage --json`'s
payload is untouched (the release's usage change is in the CLI's own text
formatting, which this console does not read).

### R30 — TUI-side and in-omp changes that do not reach Kabmo (no action)

- **`/pause` now reports draining turns and running jobs** across the
  subagent tree, and fewer redraws happen during background subagent progress.
  Both are the TUI's own rendering; `/pause` is in Kabmo's TUI-only command
  list, so it is refused rather than forwarded.
- **A task subagent no longer receives `AGENTS.md`** — including from
  additional workspace roots it rediscovers. A subagent's own context file
  list is omp's, not Kabmo's.
- **An `ask` note now names the option it belongs to** (`(note on Y: …)`), and
  a note added right after picking an answer lands on that answer rather than
  the next question's. Both change omp's own rendering of an answer, not the
  answer payload Kabmo reads (`details.results[].selectedOptions`).
- **A hashline `PUT` that restates a line next to the range** is applied
  instead of refused, and an advisor now waits out a timed 429 rather than
  dropping its review. Both are fixes inside omp.

## 18.13.1 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R27 | schema + CI pin a release behind | regenerated (420 → 421 rows) and `OMP_VERSION` 18.13.0 → 18.13.1 | `omp:schema:check` passes; 0/437 merged keys rejected; script exits 0 reporting 18.13.1 |
| R28 | restricted folders ask in every mode | `approval-gate.ts` + the routing, the prompt split, and the free-text guard | `approval-gate.test.ts` (8), `ask-frames.test.ts` (10), `approval-gate.test.tsx` (5); resolver measured per mode |
| R29 | wire / roles / tool set unchanged | none needed | wire schema byte-identical; role, tool-name and model-schema diffs 0 |
| R30 | TUI-side and in-omp changes | none needed | `/pause` is TUI-only here; subagent context and answer payloads are omp's |
# omp 18.14.0 adoption (2026-10-30)

The installed pin moved **18.13.1 → 18.14.0** (`omp/18.14.0`), which carries
18.13.2 and 18.13.3 with it. Same three steps as every bump: regenerate the
schema, re-read what the release changed, adopt whatever reaches a Kabmo
surface.

## Method

- `bun add @oh-my-pi/pi-coding-agent@18.13.1` and `@18.14.0` into a temp tree,
  then `diff -rq` over both packages (490 differing paths) and a targeted read
  of each file whose subject Kabmo touches.
- `rpc-wire.schema.json` from both versions compared whole: **67 → 73 commands,
  283 → 295 definitions**, every difference ADDITIVE.
- Every setting id in `src/**/*.ts` extracted from both trees and diffed;
  `bun run omp:schema` + `omp:schema:check`, then every merged row and every
  Kabmo extra probed against the 574 live keys of `omp config list --json`.
- Real children driven over `--mode rpc-ui` for each claim: a `/compact`
  prompt, `set_model` with an exact and a near-miss selector, `dictation_start`,
  and a `get_state` handshake.
- `.github/scripts/install-omp.sh` — the PIN the schema gate installs — bumped
  and re-run.

## Findings

### R31 — The schema and the CI pin were a release behind (fixed)

`bun run omp:schema` moved the file **421 → 431 entries** (`10 tabs / 574
settings`). Ten rows are new; `gc.autoCompress` is the only new setting with no
row, and that is upstream's own decision (it registers without a `ui` block, so
omp's panel hides it too). **0 of the 431 rows and 0 of the 16 Kabmo extras**
are rejected by `omp config list --json`.

The pin moved with it (`OMP_VERSION` `18.13.1` → `18.14.0`), because the
`Settings schema` job installs that pin and regenerates from it.

### R32 — The RPC wire grew, additively (adopted where it reaches Kabmo)

Six new commands — `navigate_tree`, `set_label`, `abort_branch_summary`,
`dictation_start`, `dictation_stop`, `live_connect` — plus `secret` on
`InputUiRequest`, the `manual_compaction_*` and `dictation_*` events, and a
`LiveConnect*` pair. No existing command or payload changed shape: `get_state`,
`prompt`, `compact`, `set_model`, `set_event_filter`, `set_ask_dialog`,
`SessionState`, `PromptAck`, `ModelInfo`, `CompactionResult`, `PromptError` and
every approval frame are byte-identical.

`MessageUpdates`' description now says delta mode REPLACES the accumulated
snapshot with the block a start/end event touches. Kabmo negotiates `"full"`
and the reason for that choice (the tool call's name/id live on the seed block)
is unchanged, so nothing moves.

`navigate_tree`/`set_label`/`abort_branch_summary` are the RPC face of `/tree`
and `/branch`, which Kabmo refuses as TUI-only and answers with its own
JSONL rewind (`rewind-file.ts`). They stay unused: adopting them would be a
second branch implementation, not a bump.

`dictation_*` is draft-only speech-to-text over RPC, which would let Kabmo drop
the `__omp_worker_stt` IPC child it spawns (`omp-stt-worker.ts`). Not adopted
here — it is a feature, not a compatibility fix — and the worker protocol is
untouched in this release (`asr-protocol.ts`, `asr-client.ts`, `models.ts` and
`stt/settings.ts` are byte-identical), so the existing path still works.

### R33 — `/subagents` is a new TUI-only alias (adopted)

18.14.0 gives `hub` the alias `subagents`. The guard table in
`shared/lib/chat/composer/tui-only.ts` is keyed on NAMES, so the alias was
forwarded to the model as literal text — the exact failure that module exists
to prevent. Measured: `/subagents` is absent from `available_commands_update`
and `handleTui` is its only handler.

### R34 — A manual compaction is now announced (adopted)

`compact` (RPC), `/compact` (typed), and an extension's `ctx.compact()` now
emit `manual_compaction_start` / `manual_compaction_end`. Kabmo folded only the
`auto_*` pair. Measured on a real child: a `/compact` prompt answers
`manual_compaction_start`, then `_end`, then the `command_output` carrying
omp's own sentence — and on 18.13.1 that sequence produced NO compaction frame
at all.

Two consequences, both fixed by folding the pair into the same branch:

- `compacting` stayed false for the whole pass, so `isBusy()` reported an idle
  session while omp was rewriting the transcript. A command timeout's reset, or
  a Stop escalation, could kill a compaction the user asked for.
- `clearSessionFileCaches()` never ran on the manual path, so the scan cache
  (keyed on `(size, mtimeMs)`, which an in-place rewrite need not move) kept
  serving the pre-compaction read.

### R35 — `input` dialogs can now be secret (adopted)

`ctx.ui.input({ secret: true })` masks typed characters and forwards `secret`
on the RPC frame. Kabmo rendered every `input` as `type="text"`, so a password
would have been drawn in clear text. Both renderers now switch on it
(`extension-dialog/index.tsx`, `ask-panel/FrameControl.tsx`), and the provider
login flow — whose OAuth code field must never receive a password — now cancels
a secret prompt instead of taking it for its own.

### R36 — Provider-qualified selectors are exact now (breaking, no action)

A `provider/id` selector naming a known provider resolves exactly or not at
all; the provider-scoped fuzzy match is gone, and a near miss fails with
"Did you mean …" instead of silently running a sibling model. Measured on a
real child: `set_model aihub-brisnets-jatis/deepseek-v4` answers
`Model not found: …`, and the CLI refuses the same selector with the hint.

Nothing in Kabmo needs changing: every selector it writes is built from an
`omp models --json` row (`provider/${id}`), which is exact by construction —
`catalog.server.ts`, `resumable-model.server.ts`, `goal-auditor` and the role
editor all do this. What changes is the failure mode of a STALE stored value:
it now fails loudly rather than running the wrong model. Bare selectors
(`opus`) keep their fuzzy matching, so the free-text audit-model field is
unaffected.

### R37 — Custom tool loaders and WebMCP changed (no action)

Custom tool factories take `cwd` as their first argument instead of a `pi`
namespace, and WebMCP moved to Chrome's native support. Kabmo ships no custom
tools (its extension registers commands, not tools) and does not drive WebMCP.

### R38 — TUI-side and in-omp changes that do not reach Kabmo (no action)

`out://` replies (off by default outside the TUI), session pinning, the
`/context` viewer, prewalk model settings, HTML exports, computer-tool approval
modes, `task.file`, and the LSP/gh/browser fixes are all either TUI-only or
behind a tool Kabmo never renders. `builtin-names.ts` and `MODEL_ROLES` are
identical to 18.13.1, and `models-config-schema-bundle.ts` only gains
`discovery.advertisedReasoning` (Kabmo writes `discovery` blocks, but that key
is optional and unset).

## 18.14.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R31 | schema + CI pin a release behind | regenerated (421 → 431 rows) and `OMP_VERSION` 18.13.1 → 18.14.0 | `omp:schema:check` passes; 0/447 merged keys rejected; script exits 0 reporting 18.14.0 |
| R32 | wire grew additively | none needed for the existing surfaces | 6 commands + 12 definitions added, 0 removed; every payload Kabmo reads byte-identical |
| R33 | `/subagents` alias reaches the model as text | `tui-only.ts` + its test | guard smoke against the shipped module: refused with the notice; `/usage` and `/model opus` still pass |
| R34 | manual compaction was invisible | `frame-fold.ts` folds both pairs; 2 tests | fold smoke with the frames a real child emitted: `compacting` true → false |
| R35 | secret input drawn in clear text | both dialog renderers + the login guard; 2 tests | render smoke: `secret:true` → `type="password"`, absent → `text` |
| R36 | qualified selectors now exact | none needed | every Kabmo selector comes from an `omp models` row; near-miss measured failing |
| R37 | custom tools / WebMCP | none needed | no custom tools shipped; WebMCP unused |
| R38 | TUI-side and in-omp changes | none needed | role, tool-name and `builtin-names` diffs 0 |

# omp 18.15.0 adoption (2026-11-01)

The installed pin moved **18.14.0 → 18.15.0**. Same three steps as every bump:
regenerate the schema, re-read what the release changed, adopt whatever reaches
a Kabmo surface.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.14.0` and `@18.15.0` into a temp tree,
  then `diff -rq` over both packages (**222 differing paths**) and a targeted
  read of each file whose subject Kabmo touches.
- `rpc-wire.schema.json` from both versions compared whole: **73 → 74 commands,
  295 → 297 definitions**, every difference ADDITIVE.
- `bun run omp:schema` + `omp:schema:check`, then every merged row probed
  against the **579** live keys of `omp config list --json`.
- The TUI-only slash-command set extracted from both trees' registries
  (`handle` vs `handleTui`): **158 names, 41 TUI-only, identical in both**.
- `bun run scripts/omp-schema.mjs --check` after installing 18.15.0 globally;
  `omp models --json --kind all` and `omp config list --json` exercised on the
  installed binary (256 model rows, 579 config keys).
- The release's own `snapshotJobs` driven with a job that carries an `intent`,
  to confirm the field survives into the `wait`/`proc://` snapshot.

## Findings

### R39 — The job snapshot gained `intent`, which Kabmo dropped (fixed)

18.15.0 records the caller's `i` intent on the background job it starts, and
omp's own `/jobs` rows, `proc://` listing and jobs sheet lead with it before the
command line. Measured with the release's `snapshotJobs`:

```js
snapshotJobs({}, [{ id: 'bg_1', type: 'bash', status: 'running', label: 'bun run dev',
                    intent: 'Start the dev server', startTime: Date.now() - 42_000 }])
// [{ id:'bg_1', type:'bash', status:'running', label:'bun run dev',
//    intent:'Start the dev server', durationMs:42000 }]
```

Kabmo's `wait` and `proc://` cards parsed `label` only, so the purpose the model
had already stated was dropped and the raw command stood in for it. Both job
views now carry `intent` (`shared/lib/omp/session/{wait,proc}.ts`), and one
resolver — `jobSubject` in `shared/lib/omp/session/job-progress.ts` — decides
the subject for every job row: the intent when present, the label beneath it,
the label alone otherwise. Two tests per surface plus four on the resolver.

`intent` is set only by the tools that start a single job (`bash`), so a
`task` row has none and keeps its label — the fallback is the common path, not
an edge case.

### R40 — The settings schema and the CI pin were a release behind (fixed)

`bun run omp:schema` moved the file **431 → 435 entries** (`10 tabs / 579
settings`). Four rows are new: `providers.openai-codex.daybreak` (providers /
Protocol), `task.perCallModel` and `task.perCallModelAllow` (tasks / Subagents),
`title.refreshAfterPrompts` (tasks / Modes). **0 of the 435 rows** are rejected
by `omp config list --json`.

One new upstream condition arrives with them, `perCallModelAllowNotProject`: it
hides the allowlist row when a PROJECT layer supplies it, and `omp config list
--json` carries no provenance, so this panel degrades it to visible — exactly
the decision `contextFilesExtraNotProject` and `restrictedFoldersNotProject`
already take (`isConditionMet`'s default arm).

The pin moved with it (`OMP_VERSION` `18.14.0` → `18.15.0`), because the
`Settings schema` job installs that pin and regenerates from it.

### R41 — The RPC wire grew by one command (adopted nowhere, by design)

74 commands and 297 definitions: `get_session_lease` plus
`GetSessionLeaseParams`/`GetSessionLeaseResult` (`{held: string[], unknown:
string[]}`). `RpcAgentEvent`, `RpcInbound`, `RpcServerFrame`, `RpcNotification`,
`SessionState`, `PromptAck`, `ModelInfo` and every approval frame are
byte-identical.

Not adopted. Kabmo already answers both halves of the lease question with the
same primitive omp uses: `lease-probe.server.ts` probes the `flock` and
`lease-holder.server.ts` names the holding pid, which RPC cannot (the report
lists ids, not owners). Replacing that with an RPC round-trip would lose the
pid, and the pid is what maps a holder to the Kabmo instance a client must be
relayed to.

### R42 — `title.refreshAfterPrompts` is unreachable under rpc-ui (no action)

The new setting retitles a generated title once the judge finds it stale. It is
gated by `#scheduleTitleRefresh`, which opens with `if ($env.PI_NO_TITLE)
return`, and `main.ts` sets `PI_NO_TITLE=1` for `--mode rpc`, `rpc-ui` and
`acp`. Kabmo's children run `--mode rpc-ui`, so the row exists in the panel and
changes nothing there. Kabmo owns titling through its own `/rename` path
(`session/auto-title.server.ts`), which is a different mechanism entirely.

### R43 — `task.perCallModel` grants a model per subagent call (no action)

`off` by default. Turning it on lets a task item or an eval `agent()`/
`workpool()` call name one exact model, approved against
`Settings.grantAuthority()` (an operator-only view that deliberately excludes
project settings) and narrowed by `task.perCallModelAllow`. Kabmo never sends a
per-call `model` on a task item — subagent work is spawned by the agent itself,
through omp's own task tool — so there is no selector here to approve. The row
is editable in the panel because it is a real omp setting; enabling it changes
what the MODEL may do, not what Kabmo sends.

### R44 — TUI-side and in-omp changes that do not reach Kabmo (no action)

Asking a dialog to close when a USER-queued message arrives, the eval kernel
restart notice, snapcompact's kept text for image-less models, job captions
written by the `widget` role, `/fast` accepting `ultrafast` from a relay's
`service_tiers`, the LSP Rust-crate rescan, and the STT preview throttle. Each
is inside omp's own TUI or its own tools. The STT worker protocol Kabmo speaks
(`asr-protocol.ts`, `asr-client.ts`, `models.ts`, `stt/settings.ts`) is
byte-identical, so `omp-stt-worker.ts` is untouched.

`builtin-names.ts`, `MODEL_ROLES` and the 41 TUI-only slash commands are
identical, so `tui-only.ts` needs no new row.

## 18.15.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R39 | job `intent` dropped from both job cards | `wait.ts`/`proc.ts` parse it; `jobSubject` picks the subject; 2 panel tests | render smoke: intent drawn ABOVE the command on both cards; a task row with no intent still reads |
| R40 | schema + CI pin a release behind | regenerated (431 → 435 rows) and `OMP_VERSION` 18.14.0 → 18.15.0 | `omp:schema:check` passes; 0/435 rows rejected by `omp config list --json` |
| R41 | `get_session_lease` added | none — Kabmo's `flock` probe also names the holder pid | wire diff: 1 command + 2 definitions added, 0 removed, every read payload byte-identical |
| R42 | title refresh is PI_NO_TITLE-gated | none needed | `main.ts` sets it for `rpc-ui`; Kabmo titles through its own `/rename` |
| R43 | per-call model grant | none needed | Kabmo sends no per-call `model` on task items |
| R44 | TUI-side / in-omp changes | none needed | STT worker modules, `builtin-names.ts`, `MODEL_ROLES` and the 41 TUI-only names all byte-identical |

# omp 18.16.0 adoption (2026-11-02)

The installed pin moved **18.15.0 → 18.16.0**. Same three steps as every bump:
regenerate the schema, re-read what the release changed, adopt whatever reaches
a Kabmo surface.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.15.0` and `@18.16.0` into a temp tree,
  then `diff -rq` over both packages (**148 differing paths**) and a targeted
  read of each file whose subject Kabmo touches.
- `rpc-wire.schema.json` from both versions compared as a whole **and** as a
  flattened leaf map: **74 commands, 297 definitions, 0 added, 0 removed, 0
  changed**; the only leaf that moved is `BashResult.minimized` gaining
  `"type": "object"`.
- The schema generator was proved deterministic before trusting it: run against
  a temp 18.15.0 tree it reproduces the committed file **byte-for-byte**
  (435 entries), and against 18.16.0 it writes 438.
- `bun run omp:schema` + `omp:schema:check`, then every merged row probed
  against the **582** live keys of `omp config list --json` (0 rejected).
- The TUI-only slash-command set extracted from both trees: unchanged, so
  `tui-only.ts` needs no row.
- A live probe of the new `minimized` record: `omp --mode rpc-ui` in a
  60-commit temp repo, one `bash` command `git --no-pager log`, which answered
  `{filter:"git", inputBytes:10970, outputBytes:3905, artifactId:"0"}` and wrote
  `<sessionId>/0.bash-original.log`.

## Findings

### R45 — A minimized `bash` result said nothing about the rewrite (fixed)

18.16.0 returns `details.meta.minimized` when its shell minimizer compressed the
command's output, and its own TUI states it (`Minimized: git 120.4KB → 3.2KB`).
Kabmo rendered the compressed body as if the command had produced it, so a
`git log` that lost 7 KB of commits looked complete — the reader had no way to
know a rewrite had happened, let alone reach the original.

`minimizedOutputOf` / `minimizedLabel` (`shared/lib/chat/tool/minimized.ts`)
parse and format the record; the collapsed card states it as a `warn` fact
**before** the line count (the count describes the rewrite), and the Bash panel
draws a `Minimized <filter> <in> → <out>` strip above the command window.

### R46 — The lossless original had no path through the artifact chip (fixed)

`minimized.artifactId` names a file of a kind Kabmo did not know:
`bash-original`, beside the `bash` stream the truncation record points at.
`artifactRefOf` now reads the minimizer record FIRST (it holds the command's own
bytes; a truncation record only ever holds the already-rewritten stream),
returns `kind: 'bash-original'`, and derives `elidedBytes` as
`inputBytes - outputBytes`. `ARTIFACT_KINDS` already carried `bash-original`,
so the route and the reader needed no change.

Verified end to end: the chip opens the modal with
`10.7 KB · 360 lines · 6.9 KB elided inline` for the probe session, and
`GET /api/omp/artifact?…&kind=bash-original` answered `200` with the 3962-byte
original of a real Kabmo session's minimized `read`.

### R47 — The schema and the CI pin were a release behind (fixed)

`bun run omp:schema` moved the file **435 → 438 entries** (`10 tabs / 582
settings`). Three rows are new: `btw.inject` and
`composer.predictionAlternatives` (interaction / Input),
`hindsight.globalScope` (memory / Hindsight). **0 of the 438 rows** are rejected
by `omp config list --json`.

One new upstream condition arrives with the alternatives row,
`composerPredictionsEnabled` (`composer.predictions === true`).
`isConditionMet` now answers it — the default arm would have shown a modifier
row whose parent was switched off.

The pin moved with it (`OMP_VERSION` `18.15.0` → `18.16.0`), because the
`Settings schema` job installs that pin and regenerates from it.

### R48 — New rows that have no Kabmo surface (no action)

- `btw.inject` drafts an `<inject>` steering block for omp's own `Alt+I`. Kabmo's
  side panel is its own child with its own transcript; there is no inject path
  to wire, and the row stays editable because it is a real omp setting.
- `composer.predictions` / `composer.predictionAlternatives` are the TUI
  composer's ghost text. Kabmo's composer has no prediction surface.
- `hindsight.globalScope` widens what the MODEL may retain (a memory every
  project recalls). It changes what the agent may do, not what Kabmo sends —
  the same class as `task.perCallModel`.

### R49 — Changes that do not reach Kabmo (no action)

The release's remaining work is inside omp: `/resume` filling from
`history.db` (`PickerListing` is a TUI picker type; Kabmo reads the JSONL and
its own sidebar snapshot), `mountedTools` on a task entry (Kabmo never reads a
task entry's tool list), the date-cwd reminder journal (a session `custom` entry
with no content, which `noticeFromCustomMessage` already drops), the prompt-preflight
error class (it reaches RPC as a thrown prompt error, which `frame-fold` already
surfaces as `prompt_error`), `gh`'s origin correction and the browser/cmux fixes.

`builtin-names.ts`, `MODEL_ROLES`, the 41 TUI-only slash commands and the STT
worker modules are unchanged.

## 18.16.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R45 | minimized rewrite invisible on the card | `minimized.ts` + `bash-facts.ts` + Bash strip; 10 unit tests + 2 panel tests | browser smoke on a real 18.16.0 session: chip reads `git 10.7 KB → 3.8 KB`, strip reads `Minimized git 10.7 KB → 3.8 KB` |
| R46 | lossless `bash-original` unreachable | `artifactRefOf` reads `minimized` first, kind `bash-original` | chip opened the modal at `360 lines · 6.9 KB elided`; route answered the real file |
| R47 | schema + CI pin a release behind | regenerated (435 → 438) and `OMP_VERSION` 18.15.0 → 18.16.0 | `omp:schema:check` passes; 0/438 rows rejected; generator proved byte-identical at 18.15.0 first |
| R48 | three new rows, no Kabmo surface | none needed | each verified TUI-only or model-capability only |
| R49 | TUI/internal changes | none needed | wire diff 0 added/removed/changed; name and role tables byte-identical |

# omp 18.17.0 adoption (2026-11-06)

The installed pin moved **18.16.0 → 18.17.0**. Same three steps as every bump —
regenerate the schema, re-read what the release changed, adopt whatever reaches a
Kabmo surface — plus one operational fact this release exposed: the schema
generator reads the **npm package**, not the `omp` binary, so a machine whose
binary self-updated to 18.17.0 still regenerates the 18.16 schema until
`bun add -g @oh-my-pi/pi-coding-agent@18.17.0` runs.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.16.0` and `@18.17.0` into a temp tree,
  then `diff -rq` over both packages (**431 differing paths**) and a targeted
  read of each file whose subject Kabmo touches.
- `rpc-wire.schema.json` from both versions compared as a whole and as a
  flattened leaf map: **74 commands (unchanged), 297 → 298 definitions, 0
  removed, 0 changed** beyond the additions listed under R52; all **33
  `RpcAgentEvent` variants byte-identical**. `builtin-names.ts` and
  `MODEL_ROLES` identical.
- The schema generator was proved deterministic before trusting it: run against
  a temp **18.16.0** tree it reproduces the committed file **byte-for-byte**
  (438 entries), and against 18.17.0 it writes **450** — twice, from two
  independent trees.
- `bun run omp:schema` + `omp:schema:check`, then every merged row probed
  against the **602** live keys of `omp config list --json` (0 rejected).
- The slash-command registry extracted from both trees: 88 → 89 specs, and the
  **47-name TUI-only set is unchanged**. `unpin` (the one addition) carries a
  text-mode `handle`, so it is *not* TUI-only and `tui-only.ts` needs no row.
- Live probes against a real 18.17.0 child: direct `bash` calls (truncation
  fields), full agent turns (tool-result `details`, progress-frame volume,
  protocol-v2 chunking).

## Findings

### R50 — `wait` lost its 30-minute cap, and the card kept counting down (fixed)

18.17.0 deletes `WAIT_MAX_MS` and the `"Wait limit reached…"` answer. A blocking
wait now returns when its window elapses with nothing new, and the window climbs
a ladder — **5 s, 10 s, 30 s, 60 s, 5 min** — across back-to-back idle waits,
resetting to the floor once the agent works in between. From the second rung it
appends a `<system-notice>Nothing new after … of back-to-back waits` block saying
waiting is not progress. Neither the rung nor the streak is a field: both are in
that prose.

Kabmo stated the old ceiling and counted down to it (`0:07 left of 30:00`),
which after the removal claimed a budget omp no longer has. `shared/lib/omp/
session/wait-idle.ts` now owns `WAIT_LADDER_MS` and parses the two sentences
(`waitIdleOf` / `waitIdleLabel`); the card drops the countdown and reports the
outcome (`idle 10s`, `idle 15s total`) instead of claiming "no jobs".

### R51 — `details.waited` became an array (fixed)

`messageResult(senderId, waited: IrcMessage[])`: one wake returns every message
queued by then, oldest first. Kabmo parsed the field with `isRecord`, which
refuses arrays, so `waited` came back `undefined` — the message block and the
`message received` chip vanished silently on every new wait. `WaitView.waited`
is now `WaitMessage[]`; the single-object shape is still read because the JSONL
of a session recorded on 18.16.0 keeps it, and the transcript is what a reload
reads.

### R52 — every `bash` frame carries the embedded shell's trace (fixed)

18.17.0 stamps `details.trace` (`{units, history}`) on every progress frame and
on the final result, whether or not anyone draws it: the tool wires `onTrace`
whenever it has an `onUpdate` callback, and `display.shellVisualization` only
gates omp's own rendering. `history` repeats the command's output. Measured on
this machine:

| case | 18.16.0 | 18.17.0 |
|---|---|---|
| 40 output lines over 8 s | 43 updates / 19 KB | 82 updates / **192 KB** |
| 120 lines over 73 s | — | 242 updates / **9.2 MB** (3.3/s) |
| 40 000-line result | 3 updates / 153 KB, max frame 51 KB | 5 updates / **1.15 MB**, max frame **311 KB** |
| `seq 1 30000` | — | trace **201 KB** on the result, `history` 201 KB of it |

A >1 MiB frame is legal only because Kabmo negotiates protocol v2 (measured: a
1005 KB frame arrived as **72 `rpc_chunk` records**). `stripShellTrace` drops the
field at the fan-out — the one point every subscriber is reached, including the
`session:<id>` topic that publishes to each open tab — and `withoutShellTrace`
drops it again when a transcript is read from disk, because omp writes it into
the JSONL too.

### R53 — the silent `bash` result changed wording (fixed)

`#formatResultOutput` now answers `"(no output, exit code 0)"` for a clean run
with nothing printed (it was `"(no output)"`). The Bash card matched only the
old string, so a command that printed nothing fell into the console branch with
omp's placeholder as its body. Both spellings now read as silence.

### R54 — `set_todos` moved its persistence (no action)

`rpc_mode`'s `set_todos` now calls `session.commitTodoPhases`, and the
`user_todo_edit` custom entry is appended inside that method instead of by the
RPC handler. The entry type and body are identical, so `todo/snapshot.ts` and the
reload path are unaffected — verified against both implementations.

### R55 — `update.auto`, and `omp update` refuses a concurrent install (no action)

`update.auto` (default `false`) lets omp install a release in the background;
`omp update` now refuses while another update is installing. Kabmo still drives
`omp update` explicitly from `/api/omp` and reads its exit code, so the refusal
arrives as an error rather than a silent no-op. The row stays editable: it is a
real omp setting, and the panel is the only place to reach it.

### R56 — ovnfs changes what the agent does with worktrees (no action)

When the `ovnfs` binary is found (or `ovnfs.path` is set), omp's system prompt
tells the agent to open ovnfs checkouts instead of git worktrees or copies, and
isolated subagents run in checkouts under `isolation.backend: auto`. That is
agent behaviour, not a Kabmo surface — the workspace panels still read the repo
the user opened, and a checkout is a separate path the agent reports itself.

### R57 — settings rows with no Kabmo surface (no action)

Twelve rows arrive (`display.shellVisualization`, `tui.colorfulMarkdown`,
`tui.motion`, `tui.maxFps`, `tui.spinnerInterval`, `extensionRenderers.
transcriptPresenters`, `spotlight.experiment.enabled`, `magicKeywords.chillax`,
`update.auto`, `ovnfs.path`, `task.workerThreads`, `providers.
openaiResponsesWebsockets`); all are TUI-only or a model capability, and all stay
editable because the panel is the only path to an omp setting. `textVerbosity`'s
**default moved `medium` → `low`** and `edit.mode` gained `none`, both carried by
the regenerated schema. `skills.manualSkills` exists live but has no `ui` block,
so it is absent from omp's own panel too — the generator drops it by design.

## 18.17.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R50 | wait cap gone, countdown lied | `wait-idle.ts` (ladder + prose parser); card badge and chip state the idle window | 8 unit tests on the parser/label; 3 panel tests (no `left of`, `idle 15s total`, a service wake is not idle) |
| R51 | `waited` array dropped the message | `WaitView.waited: WaitMessage[]`, both shapes parsed; panel lists every message | unit tests for array + legacy object + empty; panel test renders two messages in order |
| R52 | `details.trace` flooded frames and JSONL | `shell-trace.ts`; stripped at `EventFanout.emit` and on transcript reload | 8 strip tests (incl. a fan-out emit with a real-shaped frame) + reload test; measured the field's cost on a live child |
| R53 | silent bash rendered the placeholder | `isSilent` matches both spellings | 2 panel tests (`(no output, exit code 0)`, `(no output)`) |
| R54 | `set_todos` persistence moved | none needed | entry type and body compared in both implementations |
| R55 | `update.auto` + concurrent-install refusal | none needed | Kabmo still runs `omp update` and surfaces its exit code |
| R56 | ovnfs checkouts replace worktrees | none needed | agent behaviour, no Kabmo reader |
| R57 | schema + CI pin a release behind | regenerated (438 → 450, 582 → 602 settings) and `OMP_VERSION` 18.16.0 → 18.17.0 | `omp:schema:check` passes; 0/450 rows rejected; generator byte-identical at 18.16.0 first, 450 deterministic at 18.17.0 |

# omp 18.18.1 adoption (2026-11-08)

The installed pin moved **18.17.0 → 18.18.1**, carrying 18.18.0. This one is a
**settings-identical** release: the schema does not move by a byte, and the only
code Kabmo changes is a comment. The pin still moves, because the patch carries
crash fixes in the embedded shell that took whole sessions down.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.17.0` and `@18.18.1` into a temp tree,
  then `diff -rq` over both packages (**120 differing paths**, 74 under `src/`).
- `rpc-wire.schema.json` compared whole and as a flattened leaf map: **74
  commands, 298 definitions, 0 removed, 3 added leaves, 1 changed leaf (a doc
  string)**; all **33 `RpcAgentEvent` variants byte-identical**.
- The schema generator run against 18.18.1 produces a file **byte-identical to
  the committed 18.17.0 one** (`10 tabs / 602 settings`, 450 rows), from a clean
  temp tree as well as in place. `omp config list --json` still answers **602**
  keys and **0 of 450 rows is rejected**.
- Slash registry extracted from both trees: **89 specs, 47 TUI-only names**,
  identical row for row. `builtin-names.ts` and `MODEL_ROLES` identical.
- Live child probe: the `ready` frame now advertises
  `supportsBashExcludeFromContext: true`; a real `bash` tool call carries
  `details.cwd`, `details.trace` and the rest of the 18.17.0 shape.

## Findings

### R58 — the settings surface did not move (no action)

Nothing to regenerate beyond proving it: `textVerbosity`, `edit.mode` and the
twelve rows 18.17.0 added are unchanged. `spotlight.experiment.holdout`'s
default moves `0.15 → 0.05` upstream, but that setting carries no `ui` block, so
neither omp's own panel nor this schema offers it — the generator's rule, not a
gap.

### R59 — the shell trace is now gated by `display.shellVisualization` (doc only)

18.17.0 emitted `details.trace` regardless of the setting; 18.18.0 omits it —
from progress frames, results and saved sessions, ACP included — when the row is
off. The default is still `true`, so the field arrives unless an operator turns
it off, and Kabmo keeps dropping it at the fan-out and on reload. The module doc
in `shared/lib/omp/session/shell-trace.ts` said the setting "only gates omp's own
drawing"; that sentence is now false and was corrected.

### R60 — `cd <dir>; …` is hoisted, and `details.cwd` names where it ran (adopted by the field)

A leading `cd <dir>;` used to run the remainder in the session cwd. It now
hoists into `<dir>` when that path exists (and is not an internal-scheme URL),
and the result carries `details.cwd` plus `details.cdSeparator: ';'` for
renderers that redraw the command. Kabmo's Bash card already read `details.cwd`,
so the directory now appears beside the command; the command itself is still
rendered as the model wrote it, so the `cd` is not lost. A panel test pins that
the new field reaches the line.

### R61 — `bash.excludeFromContext` and its `ready` capability (no action)

The RPC `bash` command accepts `excludeFromContext: true` to keep a run out of
the model's context like terminal `!!`, and the `ready` frame advertises
`supportsBashExcludeFromContext`. Kabmo has no first-party caller of that
command — the terminal panel and the Command Runner spawn their own children —
so there is nothing to exclude and no capability gate to add. It is recorded
here so the next reader does not mistake the missing option for an oversight.

### R62 — upstream fixes and internals (no action)

The release's reason to take it: the embedded shell no longer crashes on a bare
`[` mid-stream, on bytes that are not valid UTF-8, or on a long multi-byte
assignment, and `grep -e`/`rg -e` accept dash-leading patterns. Also upstream and
invisible here: the compound-command approval matcher and `file-approval` (they
change WHEN omp asks; Kabmo renders whatever dialog arrives), the `LANG`/
`LC_ALL=C.UTF-8` pin for agent commands (it makes tool messages and sort order
machine-independent), the title path for a prompt with no titleable text (gated
by `PI_NO_TITLE`, which `rpc-ui` still forces, and Kabmo titles itself),
`ShellTraceBytes` (no trace reader), prewalk/subagent/MCP/hindsight/browser/LSP
fixes, and the Rust SDK's `exclude_from_context` fields.

## 18.18.1 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R58 | schema identical | none — regenerated to prove it | 450 rows both, byte-identical file; 0/450 rejected; 602 live keys |
| R59 | trace gated by a setting | module doc corrected; strip unchanged | generator diff + the gating read in `tools/bash.ts` |
| R60 | hoisted `cd`, `details.cwd` | panel test pins the new field | 5 Bash panel tests pass; the field and the hoist read in `tools/bash.ts`, whose `stamp()` attaches it to the result and every progress frame |
| R61 | `excludeFromContext` capability | none needed | no non-mock caller of RPC `bash` in `src/` or the plugins |
| R62 | fixes and internals | none needed | wire 0 removed / 3 additive leaves; name, role and slash tables identical |

# omp 18.18.3 adoption (2026-11-09)

The installed pin moved **18.18.1 → 18.18.3**, carrying 18.18.2. The settings
panel moves by three description strings, but the `ask` tool changes SHAPE, and
that is the reason this bump is not a comment.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.18.1` and `@18.18.3` (plus
  `@oh-my-pi/pi-tui@18.18.3` for the form helpers) into temp trees, then `diff -r`
  over `src/`.
- `rpc-wire.schema.json` compared whole: **74 commands, 299 definitions**
  (298 before), **0 removed, 1 added definition** (`ParentIrc`) and **1 added
  leaf** (`parentIrc` on the steer envelope); all 33 `RpcAgentEvent` variants
  byte-identical.
- The schema generator run against 18.18.3 produces **10 tabs / 604 settings /
  450 rows** (602 settings before), from a clean temp tree and in place.
  `omp config list --json` answers **604 keys**, and **0 of 450 rows** is
  rejected.
- Slash registry diffed file by file: **89 specs, 47 TUI-only names**, identical.
  `builtin-names.ts` and `MODEL_ROLES` identical.
- The `ask` reshape read in `src/tools/ask.ts`, `src/modes/rpc/rpc-mode.ts`
  (`RpcExtensionUIContext` has no `formDialog`; `askDialog` is only reached by
  extensions and the ratchet) and `pi-tui/src/html-form/{parse,data}.ts`.

## Findings

### R63 — two settings rows arrive without a `ui` block (regenerate only)

`gc.strip` and `gc.stripAfterDays` (18.18.2's `omp gc --strip`) carry no `ui`
block, so neither omp's panel nor this schema offers them and the row count stays
450. Three descriptions do change — `tui.mouse` (wheel capture), `mnemopi.dbPath`
(`~` resolves to home), `task.eager` ("subagents keep the model's own policy") —
which is what the regenerated file carries.

### R64 — the `ask` tool takes an HTML form, and answers a different way (adopted)

18.18.3 replaces `{ questions: [...] }` with `{ html }`. The RPC host has no
`formDialog`, so `AskTool` walks the form's NAMED controls one dialog at a time
(`select`/`input`/`editor`, titled with `fieldQuestions`' derivation), and the
result carries `details.answers[] = { name, question, answer }[]` plus
`timedOut`; the text is `User answers:\n{json}`. `set_ask_dialog` no longer
reaches the tool at all.

Kabmo read `questions[]`, so a live 18.18.3 ask produced no questions, no
grouping and a raw-output card. What ships with this bump:

- `src/shared/lib/chat/ask-form/` — a small parser mirroring
  `parseHtmlForm`/`fieldQuestions` for labels, captions, legends, lone options,
  selects, checkbox groups and the appended `Other` row. Cross-checked field by
  field against omp's own derivation on seven form shapes; the one mismatch it
  found is load-bearing: a top-level `<fieldset>` starts a NEW section, so the
  paragraph above it does not caption its fields (the legend does). Deriving
  `Sessions live in memory…` where omp titles the dialog `Session store` left
  the live `select` unclaimed, and `splitAskFrames` handed it to the modal —
  which has no ask body. The parser resets the caption at a top-level
  fieldset.
- `parseAskQuestions` prefers `html`, and still reads the pre-18.18.3
  `questions[]` that persisted sessions carry.
- `parseAskResult` reads `details.answers`, then the JSON in the result text,
  then the older `results`/`selectedOptions` shapes.
- `askQuestionForTitle` matches decorated titles — `(2 selected) `, ` (2/3)`,
  and the ` (Enter a number)` suffix of a re-asked text field.

The fallback also got STRICTER: a `select` response must be a label omp offered
(`labels.indexOf`; a typed answer matches nothing and `cancelAsk` abandons the
tool call). Kabmo hid `Other (type your own)` and sent typed text in its place,
which 18.18.3 refuses; the card now sends the row, and the follow-up `input`
titled with the same question carries the text.

### R65 — `ParentIrc` on a steer (no action)

A steer from a parent agent now carries `parentIrc: { from, body }`, so a host
can render the message the parent wrote instead of the model-facing envelope.
Kabmo runs top-level sessions and renders the envelope it sends itself, so the
field is unused. It is additive and typed, so nothing else moves.

### R66 — upstream internals (no action)

`omp gc --strip` and its two settings, overlapping-`bash` calls running in a copy
of the session shell, `logoutCredential()`/`SessionStorage.scanLines()` host API
changes, the `sloppy` edit's partial apply, and the shell's Windows/`zsh`
fixes. None has an RPC surface Kabmo reads.

## 18.18.3 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R63 | 604 settings, 450 rows, 3 descriptions | schema regenerated; pin bumped | `omp:schema:check` passes against 18.18.3; 604 live keys; 0/450 rejected |
| R64 | `ask` form shape + answers + strict labels | `ask-form/`, new result paths, title matcher, Other row sends itself | 8 parser tests, 20 ask tests, 307 ask-adjacent tests; shapes read from `tools/ask.ts` and `rpc-mode.ts` |
| R65 | `ParentIrc` additive | none needed | wire diff: 0 removed, 1 added definition, 1 added leaf |
| R66 | host-side internals | none needed | slash, names and role tables identical; no RPC command added |

# omp 18.18.6 adoption (2026-11-10)

The pin moved **18.18.3 → 18.18.6**, carrying 18.18.4 and 18.18.5. 18.18.5 is a
catalog-only release (Claude Fable 5.2 / Mythos 5.2, the Otari gateway, Google
Antigravity paused by an auth rule), which Kabmo reads through `omp models
--json` and therefore needs no code for. The settings surface and the RPC wire
are effectively unchanged; the reachable change is the prose a timed-out `wait`
returns.

## Method

- `bun add @oh-my-pi/pi-coding-agent@18.18.3` and `@18.18.6` (plus the matching
  `pi-tui`) into temp trees, then `diff -r` over `src/` — 57 files differ.
- `rpc-wire.schema.json` compared whole: **74 commands, 299 definitions**,
  byte-identical in both trees (0 added, 0 removed, 0 changed), as are the 15
  notifications, 13 session-event variants and 14 server-frame variants.
- The schema generator run against 18.18.6 produces **10 tabs / 604 settings /
  450 rows**, from a clean temp tree and in place. The only byte difference is
  `lsp.enabled`'s description, which now names diagnostics and format-on-write.
- `builtin-names.ts`, `config/model-roles.ts` and the 89-spec slash registry
  (47 TUI-only names) are byte-identical.

## Findings

### R67 — a timed-out `wait` names the next rung (adopted)

18.18.4/18.18.6 changed the sentence Kabmo's idle parser reads:

- 18.18.3: `No reply within 5.0s.` / `No service finished within 5.0s. Read
  proc:// for status.`
- 18.18.6: `No reply within 5.0s; a back-to-back wait allows up to 10s.` /
  `No service finished within 5.0s; a back-to-back wait allows up to 10s. Read
  proc:// for status.`
- a wait that watched jobs now prepends its snapshot and appends `No job
  finished within 30s; a back-to-back wait allows up to 60s.`

`waitIdleOf` required the trailing period, so the card's `idle 5.0s` chip and
the summary's `idle 5s` fact both disappeared after the bump. The regex now
accepts `;` after the window and the `job finished` subject, and the old period
stays valid because persisted sessions carry the 18.18.3 sentence. The job
subject is new coverage: a job-timeout wait previously carried no idle prose at
all.

### R68 — delivery lines and `settledAtMs` (no action)

A settled job's model-facing result now says how it reached the caller —
"delivered by this wait", "handed over by this snapshot … superseded its queued
completion push", or "not auto-delivered … it had already finished 2m before
this call" — and `JobSnapshot` gains `settledAtMs`. The lines are prose in the
tool text and the field is additive; the card draws status, span and intent from
the same snapshot, so nothing Kabmo parses changed. Showing the delivery line
verbatim would duplicate `wait-parts`' own status chip.

### R69 — `todo append` without a phase succeeds (no action)

18.18.3 rejected an `append` with no `phase` ("Missing phase name"). 18.18.6
targets the in-progress task's phase, then the first pending task's phase, then
the last phase, then a new `Tasks` phase. Kabmo parses the resulting checklist
from the tool text (`shared/lib/chat/todo/parser.ts`), so the successful shape
needs no code; the old error is no longer produced.

### R70 — catalog, SDK and host internals (no action)

18.18.4 adds `PromptOptions.followUps` / `DroppedPrompt.followUps` and usage
reporters (`onUsage`, title spend) to the SDK, stops advertising `task`'s
per-call `model` unless `task.perCallModel` is on, and fixes retry fallback
chains, abort budgets, compaction looping and LSP indent detection. 18.18.6
gates write/edit writethrough on `lsp.enabled`, fixes ask notes, MCP
command-backed headers, session-file id re-indexing, `gc --strip` retention and
the Tern/browser rendering paths. None of these changes an RPC command, an
event payload, a settings row or a tool-result field Kabmo reads.

## 18.18.6 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R67 | wait timeout sentence gains `; a back-to-back …` and `No job finished` | `wait-idle.ts` regex accepts both forms; card and summary tests added | 8 idle tests, summary-wait tests; shapes read in `tools/wait.ts` and `prompts/tools/wait-idle.md` |
| R68 | delivery lines + `settledAtMs` additive | none needed | wire unchanged; field read in upstream `async/job-control.ts`, absent from any Kabmo parser |
| R69 | `todo append` defaults its phase | none needed | parser reads tool text only; upstream `tools/todo.ts` |
| R70 | catalog/SDK/host fixes | none needed | 74 commands / 299 definitions byte-identical; names, roles and slash registry identical; 604 settings / 450 rows |

# omp 18.18.9 adoption (2026-11-11)

The pin moved **18.18.6 → 18.18.9**, carrying 18.18.7 and 18.18.8. The RPC
wire is unchanged; the reachable change is how a message that ends a `wait` is
delivered, plus a settings split for saved-reset auto-redeem.

## Method

- `bun add @oh-my-pi/pi-coding-agent@18.18.6` and `@18.18.9` (plus the matching
  `pi-tui`) into temp trees, then `diff -rq` over `src/` — 128 files differ.
- `rpc-wire.schema.json` compared whole: **74 commands, 299 definitions**, and
  every notification/event variant byte-identical in both trees.
- The schema generator run against 18.18.9 produces **10 tabs / 608 settings /
  453 rows**, from a clean temp tree and in place. The diff is only the reset
  keys below plus `source`.
- `builtin-names.ts`, `MODEL_ROLES` and the slash registry are byte-identical.
  The three `smithery-*` MCP subcommands removed upstream had no Kabmo copy and
  no guard row (they are `/mcp` subcommands, not slash names).

## Findings

### R71 — saved-reset auto-redeem is per window (schema only)

`codexResets.autoRedeem` becomes `codexResets.autoRedeem5h` +
`codexResets.autoRedeemWeekly`; `claudeResets.autoRedeem` becomes
`claudeResets.autoRedeem5h` + `autoRedeemWeekly` + a new `autoRedeemFable`.
omp's settings migration folds the legacy boolean/tri-state into both window
keys on read, so no stored Kabmo value needs rewriting. The panel is
schema-driven and carries the new rows; nothing outside the committed schema
names the old key.

### R72 — a message that ends a `wait` is its own turn (adopted)

18.18.9 deletes `messageResult` / `drainPendingInbox` and `waited` from
`CoordinationDetails`. `handOffMail` gives the message to the recipient
session, which injects a `customType: "irc:incoming"` turn and runs it as a
user turn; the wait answers `Wait interrupted by message.` with
`{ op: "wait", jobs: [], interrupted: true }`.

Kabmo's wait card read `details.waited`, so after the bump every message that
ended a wait disappeared from it. The wait card now shows `interrupted`, and
the injected turn is mapped from `details.from` / `details.message` (the row's
content is omp's `<irc>` prompt envelope, which must never be shown). Both
transcript paths get the same row: live (`mapper.ts`) and JSONL reload
(`noticeFromCustomMessage`). The timeline draws it with the new `IrcNotice`
card; the wait card's message block stays for sessions recorded on 18.17.0
through 18.18.6, whose JSONL still carries `waited`.

Measured on a real persisted entry: the JSONL `details` is
`{ id, from, message }`, and `content` is the full `<irc>` envelope with the
reply instructions.

### R73 — `ask` option notes (no action)

18.18.8 lets a TUI form attach a note to a selected option and returns
`details.notes[]` (`{ name, question, option, value, text }`). The RPC host has
no `formDialog` and answers the form field by field through
`select`/`input`/`editor`, so it cannot produce a note. Kabmo's ask card reads
`details.answers`, whose shape is unchanged.

### R74 — context split, shell, browser, catalog (no action)

18.18.7–9 add instruction-file and skill categories to `/context` and
`instructionFilesTokens` to session statistics (TUI/overlay and an additive
stats field Kabmo does not read), make the shell's built-in `jq` behave like
jq 1.8.2, add Hacker News/Sofya search engines and the Smithery removal
(catalog, read through `omp models --json`), persist launch services for
non-interactive sessions, and fix browser relay/`tab.*` handling, `/tan`
completion wording, async-job delivery text and AppContainer/Windows shell
paths. None changes an RPC verb, event payload or tool-result field Kabmo
parses.

## 18.18.9 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R71 | auto-redeem split per window | schema regenerated; no code names the old key | 608 settings / 453 rows; five new keys, two removed (net +3 rows); panel tests pass |
| R72 | wait no longer carries received messages | `irc-notice.ts` maps `details` in both paths; `IrcNotice` card; wait docs note the old shape | mapper + messages-map + IrcNotice tests; existing wait-card `waited` tests still pin pre-18.18.9 sessions |
| R73 | ask option notes | none needed | RPC host has no `formDialog`; `AskToolDetails.answers` unchanged |
| R74 | host/catalog/shell fixes | none needed | 74 commands / 299 definitions byte-identical; names, roles and slash registry identical |

# omp 18.19.0 adoption (2026-11-12)

The pin moved **18.18.9 → 18.19.0**. The RPC wire keeps its 74 commands and
299 definitions; the reachable change is the removal of the `blocked` todo
status, plus four new settings rows and one removed.

## Method

- `bun add @oh-my-pi/pi-coding-agent@18.18.9` and `@18.19.0` (plus the matching
  `pi-tui`) into temp trees, then `diff -rq` over `src/` — 151 entries differ.
- `rpc-wire.schema.json` compared whole: **74 commands, 299 definitions**, 0
  added, 0 removed, 5 changed (`TodoStatus`, `TodoItem`, and the doc comments of
  `AskUiRequest` / `AskAnswer` / `CancelUiResponse`). Every notification, event
  and frame variant is byte-identical.
- The schema generator run against 18.19.0 produces **10 tabs / 612 settings /
  456 rows**, from a clean temp tree and in place. The diff is the four added
  keys, the removed `task.file`, and six description-only updates.
- `MODEL_ROLES` is byte-identical and the slash registry differs only in
  `builtin-collaboration.ts`'s browser-mode implementation (no name, alias or
  handler moved). `builtin-names.ts` gains only a `toolWireName` helper.

## Findings

### R75 — the `blocked` todo status is removed (adopted)

18.19.0 deletes `blocked` from `TodoStatus`, the `blocker` field from
`TodoItem`, the `block` / `unblock` ops from `TodoOp`, the `[!]` marker and the
`, N blocked` sentence from the summary, and the blocked-only goal and
auto-complete paths in the RPC host. A snapshot saved before the removal reads
back with those tasks `pending` (`withoutBlocked`).

Kabmo's parser reads the tool text, so it keeps the status: sessions recorded
on 18.17.0–18.18.9 still carry `(blocked: …)` / `[!]` lines and the summary
sentence, and the panel must keep drawing them. New sessions cannot produce
the status, so nothing else changes. No Kabmo code sends `block` / `unblock`.

### R76 — four settings rows added, `task.file` removed (schema only)

`browser.webkit` and `browser.webkitPath` (tools / Grep & Browser) select
omp's own headless WebKit engine; `task.autoParallel` (off / suggest / on) and
`task.steps` (tasks / Subagents) let a judge split a top-level prompt and let a
spawn take ordered steps. `task.file` and the `taskFile` argument it gated are
gone. None carries a `ui.condition`, so `isConditionMet` needs no arm, and the
panel is schema-driven. Six descriptions change (`ask.timeout`, `browser.cdpUrl`,
`browser.enabled`, `browser.freezeOnTurnEnd`, `browser.headless`,
`browser.tern`).

### R77 — browser `app` grammar, doc topics, host fixes (no action)

The browser tool's `app` argument becomes a keyword (`relay`, `tern`, `webkit`,
`chromium`, `own`, `auto`), a CDP URL or an executable path, and WebKit tabs
gain a viewer on macOS. `read` gains `xd://read/sources` / `xd://read/urls` doc
topics and internal-URL schemes gain `promptReference`; `write` and `eval`
inline those topics when `read` is inactive. `gh-run-watch` normalizes GitHub
timestamps and adds step snapshots, `bash` advertises `builtins` instead of
`hasShellBuiltins`, and model modifiers now run only for a provider holding
OAuth credentials. None changes an RPC verb, event payload or tool-result field
Kabmo parses.

## 18.19.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R75 | `blocked` todo status removed | parser and types keep the status for pre-18.19.0 sessions; comments record why | parser/progress tests still pin blocked; wire diff shows the enum narrowed |
| R76 | four rows added, `task.file` removed | schema regenerated; no code names the old key | 612 settings / 456 rows; `omp:schema:check` passes |
| R77 | browser/doc-topic/host changes | none needed | 74 commands / 299 definitions, 0 added/removed; roles and slash names identical |

# omp 18.20.0 adoption (2026-11-13)

The pin moved **18.19.0 → 18.20.0**. The RPC wire keeps its 74 commands and
299 definitions; the reachable change is two new schema rows (one under a new
`Find` group) and four additive fields on the `select` UI request.

## Method

- `bun add @oh-my-pi/pi-coding-agent@18.19.0` and `@18.20.0` into temp trees,
  then `diff -rq` over `src/` — 129 entries differ.
- `rpc-wire.schema.json` compared whole: **74 commands, 299 definitions**, 0
  added, 0 removed, 1 changed (`SelectUiRequest`). Every notification, event
  and frame variant is byte-identical.
- The schema generator run against 18.20.0 produces **10 tabs / 615 settings /
  458 entries** (was 612 / 456). The diff is two added rows, one new tab group,
  and one description-only update; a third new setting, `find.hitThreshold`, is
  registered with no `ui` and therefore has no row, exactly as the generator
  treats every no-UI setting.
- `MODEL_ROLES` and the slash registry are byte-identical; `BUILTIN_TOOL_NAMES`
  is the same 30 names (`builtin-names.ts` gains a `BUILTIN_TOOL_HELP` table).

## Findings

### R78 — `select` requests carry marker hints (no action)

`SelectUiRequest` gains `initialIndex`, `selectionMarker` (`radio` / `checkbox`),
`checkedIndices` and `markableCount`. They are presentation hints: the answer
is still the single `{ value }` label (`parseValueDialogResponse` is unchanged),
and a checkbox dialog is a loop of `select` calls where the host returns the
toggled row. The fields are emitted by `requestRpcSelect` whenever its caller
passes them — the interactive TUI, a collab guest's ask fallback, and any
extension that calls `ui.select` with a marker. Kabmo's own `ask` opts into the
grouped form dialog (`set_ask_dialog`), so it never takes the field-by-field
fallback that supplies `initialIndex`; the dialog keeps answering correctly
without them. Rendering the markers would be new UI for a path the product does
not run.

### R79 — two rows added, one new group (schema only)

`encourageEdits` (boolean, default on, model / Prompt) makes omp's system prompt
carry a critical rule requiring `edit` for file edits. `find.verifyModel`
(string, tools / new `Find` group) names a model tried first for `find`'s
passage verification. Neither carries a `ui.condition`, so `isConditionMet`
needs no arm, and the panel is schema-driven; the description update is
`model.toolCallLoopGuard.exemptTools` widening its wording to `xd://` write
devices.

### R80 — read/grep/write/proc/host changes (no action)

- `read` re-shapes a `;`/`,` path list as blocks of one call. `ReadToolDetails`
  keeps every field Kabmo reads (`displayContent`, `contentType`, `notes`,
  `displayReadTargets`), the list notice and part text are unchanged, and the
  card reads text plus images the same way.
- `grep` adds `binaryMatches` to its details and a corresponding note, and
  sanitizes control characters in matched lines. The card draws
  `details.files`/`count` and the result text; an extra warning line is prose it
  already renders.
- `write` sets a shebang file's execute bits before LSP diagnostics run;
  `proc` device results gain `touchesNoFiles`. Neither is drawn.
- Host-side and additive: the `ssh-config` discovery provider and `ssh://`
  reads, LSP `workspace/didChangeWatchedFiles` forwarding, the computer
  secure-input prompt and its option errors, `--allow-escape-sequences` with an
  old-`gh` fallback in `gh-run-watch`, and `resolveToolWireName` extraction.

## 18.20.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R78 | `select` request gains marker hints | none needed | 74 commands / 299 definitions, 0 added/removed; answer still one `{value}` label |
| R79 | two rows added, one no-UI setting | schema regenerated; no code names a new key | 615 settings / 458 entries; `omp:schema:check` passes |
| R80 | read/grep/write/proc/host changes | none needed | `ReadToolDetails` identical; `bun test` 11465 pass; `bun run lint` clean |

# omp 18.20.2 adoption (2026-11-14)

The pin moved **18.20.0 → 18.20.2**. The RPC wire is byte-identical; the
reachable change is four new schema rows and two changed defaults.

## Method

- `bun add @oh-my-pi/pi-coding-agent@18.20.0` and `@18.20.2` into temp trees,
  then `diff -rq` over `src/` — 197 entries differ.
- `rpc-wire.schema.json` compared whole: **74 commands, 299 definitions**, 0
  added, 0 removed, 0 changed. Every notification, event and frame variant is
  byte-identical, so the todo multi-target ops and the `session_clear` hook
  reach no Kabmo surface.
- The schema generator run against 18.20.2 produces **10 tabs / 622 settings /
  462 entries** (was 615 / 458). The diff is four added rows and two changed
  defaults; three new settings (`models.noJudge`, `models.noSpotlight`,
  `models.offline`) are registered with no `ui` and therefore have no row,
  exactly as the generator treats every no-UI setting.
- `MODEL_ROLES`, the slash registry and the 30 `BUILTIN_TOOL_NAMES` are
  byte-identical.

## Findings

### R81 — four rows added, two defaults changed (schema only)

`auth.unpausedProviders` (array, providers / Services) re-enables a paused
provider such as Google Antigravity. `bash.allowedEnvVars` (array, shell /
Bash) names the `KEY=VALUE` prefixes a bash allow rule may match.
`commit.enabled` (boolean, default on, tools / Available Tools) gates the
`/commit` workflow. `todo.midRunNudges` (enum `off`/`capped`/`backoff`,
default `capped`, tools / Todos) sets how often a long turn is reminded to
update its todo list. The two default changes are `grep.contextBefore` 1 → 0
and `grep.contextAfter` 3 → 0, so a default grep shows only matching lines.

### R82 — `unpausedProvidersNotProject` condition (no arm)

`auth.unpausedProviders` is the first new row to carry a `ui.condition`.
`isConditionMet` has no arm for it and its default shows the row, which is the
right answer: the panel edits the global layer, and `omp config list --json`
carries no provenance, so Kabmo cannot tell a project layer's disregarded list
from an unset one. Hiding the row would remove the only editor for a global
setting. The existing "provenance conditions degrade to visible" test now lists
it alongside the other three.

### R83 — host-side changes (no action)

`/commit` and the eval `commit` namespace, the `session_clear` extension event,
the `antigravity-cli` ACP provider, the `--no-judge` / `--no-spotlight` /
`--offline` CLI flags (their `models.*` settings carry no `ui`, so the panel
has no row for them), path-scoped
bash allow rules and per-rule `env`, TTSR `repeatMode` (per-rule config, no
panel row), composer paste formatting, `/fork` aborting an active response, and
the model-discovery retry.

## 18.20.2 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R81 | four rows added, two defaults changed | schema regenerated; no code names a new key | 622 settings / 462 entries; `omp:schema:check` passes |
| R82 | `unpausedProvidersNotProject` condition | none needed; default shows the row | `isConditionMet` default arm; panel edits the global layer |
| R83 | host-side changes | none needed | 74 commands / 299 definitions, byte-identical |

# omp 18.20.3 adoption (2026-11-16)

The pin moved **18.20.2 → 18.20.3**. The RPC wire is byte-identical; the
reachable change is three new Mnemopi rows. The release also removes the
`seance` agent and turns earlier `steps` stages into progress messages, neither
of which needs code here.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.20.2` and `@18.20.3` into temp trees
  (the generator's `OMP_SCHEMA_PACKAGE_DIR` cannot read a bare tarball tree: the
  package's `src/` imports `@oh-my-pi/omptype`, which only resolves beside a real
  install), then `diff -rq` over `src/` — 102 entries.
- `rpc-wire.schema.json` compared whole: **74 commands, 299 definitions**, 0
  added, 0 removed, 0 changed. Every notification, event and frame variant is
  byte-identical.
- The schema generator run against an installed 18.20.3 (the global install the
  version check accepts) produces **10 tabs / 625 settings / 465 entries** (was
  622 / 462). The diff is three added rows and nothing else.
- `MODEL_ROLES`, the 30 `BUILTIN_TOOL_NAMES` and `settings-ui.ts` are
  byte-identical. The slash registry loses `/seance` and gains nothing.

## Findings

### R84 — three Mnemopi rows added (schema only)

`mnemopi.recallRelevance` (enum `auto`/`on`/`off`, default `off`, memory /
Mnemopi) has the judge filter recalled memories before injection;
`mnemopi.embeddingQueryPrefix` (string) prefixes recall queries for
instruction-tuned embedders; `mnemopi.embeddingInputType` (boolean, default
off) sends `input_type` so asymmetric embedders such as NVIDIA NIM work. All
three carry `mnemopiActive`, which `isConditionMet` already answers, so no arm
is needed and the rows hide unless `memory.backend` is `mnemopi`.

### R85 — `seance` removed upstream (no Kabmo surface)

18.20.3 deletes the bundled `seance` consult agent, its slash command, its task
policy and prompts, and the `seanceSource`/`seanceSourceArtifactsDir` plumbing
that pointed `history://`, `artifact://` and `agent://` at a source pool.
Kabmo never carried the agent name, the guard row or any of those fields, so
nothing here changes.

### R86 — earlier `steps` stages arrive as progress messages (already rendered)

A stepped `task` spawn now delivers what the child returns for each earlier
stage to the spawning agent as an IRC message with `progress: true`
(`sendStepReport`), instead of only the last stage's result. Kabmo's
`ircMessageFromDetails` already keeps `progress`, and `IrcNotice` already draws
the `progress` badge, so the reports render as peer-message cards with no code
change.

### R87 — host-side changes (no action)

Browser pointer-space mapping, `tab.route`/`requests`/`waitForUrl` grammar, WebKit
engine updates and screenshot limits; an approval prompt now closes on the
call's abort signal (the RPC host passes none, so Kabmo's dialog is unchanged);
session delete ordering (the id is read before the transcript goes); `/commit`
BOM handling and C-quoted diff paths; the find tool's `lexicalFallback`;
mnemopi relevance/embedding plumbing; clipboard stderr capture; Perplexity's
sign-out wall; IDA 9.5 SDK calls; and `xd://` device URLs now refusing a
trailing line selector. None is a surface Kabmo reads.

## 18.20.3 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R84 | three Mnemopi rows added | schema regenerated; no code names a new key | 625 settings / 465 entries; `omp:schema:check` passes |
| R85 | `seance` removed upstream | none needed; Kabmo never named it | 102 differing files, no `seance` reference in `src/` |
| R86 | step reports as progress IRC | none needed | `ircMessageFromDetails` keeps `progress`; `IrcNotice` badge exists |
| R87 | host-side changes | none needed | 74 commands / 299 definitions, byte-identical |

# omp 18.21.0 adoption (2026-11-17)

The pin moved **18.20.3 → 18.21.0**. The RPC wire gains one additive definition
and the run lifecycle is reworked internally; the reachable change is one new
settings row plus the Kokoro→Phonon TTS move. No Kabmo frame handling changes.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.20.3` and `@18.21.0` into temp trees,
  then `diff -rq` over `src/` — 91 entries, 7 added/removed files.
- `rpc-wire.schema.json` compared whole: **74 commands, 299 → 300 definitions**,
  1 added (`ShellForkOutcome`), 0 removed, 1 changed description
  (`hasPendingAsyncWork`), plus the additive `BashResult.fork`.
- The schema generator run against an installed 18.21.0 produces **10 tabs /
  627 settings / 466 entries** (was 625 / 465). The diff is one added row, the
  TTS voice/speed enums, and four descriptions.
- `MODEL_ROLES`, the 30 `BUILTIN_TOOL_NAMES` and the slash registry are
  byte-identical; `settings-defs.ts` (the tab order) is unchanged.

## Findings

### R88 — `tui.renderEmbeds` added (schema only)

`tui.renderEmbeds` (boolean, default `true`, appearance / Display) invites the
agent to show pictures with `<img>` and pages with `<iframe>`. The invitation
reaches the system prompt only when `tuiTranscript` is on, which is the
interactive TUI; RPC, print, ACP and subagent sessions pass `false`
(`sdk.ts`). Kabmo's agent is therefore never told to emit embeds, and its
markdown renderer keeps escaping assistant HTML. The row is offered because the
panel is the only place a user can reach an omp setting.

### R89 — local TTS moved from Kokoro-82M to Phonon 31M (schema only)

`tts.localVoice` and `speech.voice` swap their twelve voice ids (default
`af_heart` → `harper`), and `tts.localSpeed` / `speech.speed` narrow from
0.5–2.5 to 0.8–1.3. omp migrates a stored Kokoro voice and a `local/kokoro`
speech role on read (`migrateKokoroSpeechSettings`), so no Kabmo code is coupled
to either name. The demo role catalog's TTS row now names `phonon-31m` /
"Phonon 31M" instead of the retired model.

### R90 — run lifecycle reworked; the wire shape is unchanged

A run now opens at its first `agent_start` and closes at exactly one
`agent_end`; every model loop that stops while the run goes on emits
`agent_pause`. The RPC, JSON print and collab wires keep their per-loop
`agent_end` shape (`loop-end-wire.ts`): a pause is
`agent_end {isTerminal:false, yielded, awaitingAsyncWork?}`, which is exactly
what `frame-fold.ts` and the client fold already read. Two consequences reach
Kabmo's state machine, both already correct:

- `prompt_result` now reports at a yielded pause, not only at the run's end.
  Kabmo's fold acts only on `agentInvoked:false` (a prompt that opened no turn),
  so a real run's frame still changes nothing.
- `get_state.isSettled` no longer reads `hasPendingAsyncWork` directly; the run
  stays open while a job, child agent or peer message can wake it, so the
  verdict is unchanged and `session_settled` still implies no wake source.

### R91 — `bash` fork outcome and URL-redirect writes (rendered as text)

A `bash` call that overlapped another on the session's shell now reports
`details.fork {carried, jobs}` and appends a notice naming what was lost (state,
or background jobs left in the copy). Kabmo renders the result text, so the
notice shows as-is; the field is additive. A bash redirect into a
handler-written URL (`> proc://<id>/kill`, `> xd://<tool>`) now performs the
write and reports the handler's answer as a result notice; Kabmo's extension
writes `xd://propose` through the `write` tool, whose path is unchanged.

### R92 — host-side changes (no action)

The `ask` tool's image answers (`formDialog` only; the RPC host walks the form
field by field and never carries images), `Model.reasoning` becoming optional
(Kabmo already treats `undefined` as "not reported"), `task.agentPrewalkAuto`
(no `ui` block), the browser scratch-page/`page-shot` split, MCP reconnect and
`/move` rescoping, pinned-Hub downloads, selective-commit index retries, the
Phonon TTS worker, and the `agent_pause`-aware task/registry bookkeeping. None
is a surface Kabmo reads.

## 18.21.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R88 | `tui.renderEmbeds` added | schema regenerated; row offered, no code names it | 627 settings / 466 entries; `omp:schema:check` passes |
| R89 | Kokoro → Phonon TTS | schema regenerated; demo catalog names `phonon-31m` | voice default `harper`, speed ladder 0.8–1.3 |
| R90 | run lifecycle rework | none needed; wire keeps per-loop `agent_end` | 74 commands / 300 definitions; `isTerminal:false` fold unchanged |
| R91 | bash fork + URL writes | none needed; notices render as result text | `details.fork` additive; `write` tool path unchanged |
| R92 | host-side changes | none needed | `MODEL_ROLES`, `BUILTIN_TOOL_NAMES`, slash registry identical |

# omp 18.22.0 adoption (2026-11-17)

The pin moved **18.21.0 → 18.22.0**. The RPC wire is byte-identical; the
reachable change is the settings panel's disassembler rows (and the retired
`ida` tool toggle). Binary analysis moved behind `read` selectors and eval's
`dsm` namespace, which Kabmo renders as text.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.21.0` and `@18.22.0` into temp trees,
  then `diff -rq` over `src/` — 44 entries, 14 added/removed files.
- `rpc-wire.schema.json` compared whole: **74 commands, 300 definitions**, 0
  added, 0 removed, 0 changed. `MODEL_ROLES`, the slash registry and
  `modes/settings.ts` are identical.
- The schema generator run against an installed 18.22.0 produces **10 tabs /
  629 settings / 468 entries** (was 627 / 466).
- `BUILTIN_TOOL_NAMES` loses `ida` (30 → 29 tools); Kabmo never carried it.

## Findings

### R93 — the `ida` tool became a `disassembler` backend (schema only)

`ida.enabled` is removed with the tool. Three rows replace it —
`disassembler.backend` (auto/ghidra/ida/none), `disassembler.maxOpen` and
`disassembler.idleCloseSec` (tools / Disassembler) — and Ghidra adds
`ghidra.installDir` / `ghidra.python` (tools / Ghidra). `ida.python` and
`ida.installDir` stay because the IDA backend still reads them. The panel is
the only place a user can pick the backend, so a regenerated schema without
these rows removes every path to analysis.

### R94 — `worktree.onExit` gains `force` (schema only)

`force` removes every worktree without asking, uncommitted work and gitignored
files included, keeping only commits on the branch. Kabmo offers the setting
from the schema and does not act on it (it never creates omp worktrees).

### R95 — reading an executable is metadata-only unless a view is requested

A `read` of an ELF/PE/Mach-O (extensionless included) now answers on-disk
metadata and a guidance line, and never starts a backend or provisions Ghidra;
`:overview`, `:imports` and the other views are the explicit opt-in, and an IDA
database requires `disassembler.backend=ida`. Kabmo's Read card renders the
result text as-is, so the card shows the metadata and the selector guidance the
model sees; `ReadToolDetails` is unchanged.

### R96 — host-side changes (no action)

The `dsm` eval namespace and `xd://eval/dsm` doc topic (advertised only when a
backend resolves), the Ghidra/PyGhidra managed venv, the plan review's
save-stays-open change (TUI overlay; Kabmo's review is its own `xd://propose`
flow), the session-view copy elision, ctime-based selective-commit windows with
deleted-file call matching, the LSP `PathMap`, the mlx venv refactor and the
`__omp_worker_disasm_host` selector rename.

## 18.22.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R93 | disassembler rows replace `ida.enabled` | schema regenerated; 7 rows pinned | 629 settings / 468 entries; `omp:schema:check` passes |
| R94 | `worktree.onExit` gains `force` | schema regenerated; no code acts on it | enum is `keep/ask/remove/force` |
| R95 | executable reads are metadata-only | none needed; card renders text | `ReadToolDetails` unchanged; wire byte-identical |
| R96 | host-side changes | none needed | 74 commands / 300 definitions; roles and slash registry identical |

# omp 19.0.0 adoption (2026-11-19)

The pin moved **18.22.2 → 19.0.0**. This is a breaking release upstream, and
three of its breaks reach Kabmo: the spill URL and file layout, the daemon
snapshot behind `proc://`, and the `wait` ladder. All three are adopted here.
The RPC wire keeps its 74 commands and gains one definition; the settings panel
gains six rows.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@18.22.2` and `@19.0.0` (plus the matching
  `pi-tui` and `pi-utils`) into temp trees, then `diff -rq` over `src/` — 426
  entries differ.
- `rpc-wire.schema.json` compared whole: **74 commands, 300 → 301 definitions**,
  0 commands added/removed, 1 definition added (`CacheWarmingMethod`), 2 changed
  (`CacheWarmingStartEvent`/`CacheWarmingEndEvent` gain a required `method`),
  and one description (`ManualCompactionStartEvent`). `MODEL_ROLES`,
  `tools/builtin-names.ts` (29 tools) and the slash registry are identical.
- The schema generator run against an installed 19.0.0 produces **10 tabs /
  638 settings / 477 entries** (was 632 / 471).
- `composer.predictions` flips its default `false → true`; no new
  `ui.condition` arrives, so `isConditionMet` needs no arm.

## Findings

### R97 — `artifact://<id>` became `local://<id>.log` (code)

The spill file moved from `<sessionDir>/<id>.<kind>.log` to
`<sessionDir>/<id>.log` at the session's `local://` root, and the URL in the
result text is now `local://<id>.log`. The `details` record is unchanged
(`meta.minimized.artifactId`, `meta.limits.columnTruncated.artifactId`), so the
chip still finds the id; only the reader's path changed. `readArtifact` probes
`<id>.log` first and falls back to the legacy `<id>.<kind>.log`, because a
session recorded before the pin still names one. A new spill reports
`kind: 'spill'`; the client ignores the field.

### R98 — `proc://` reports a `UnitSnapshot`, not a `DaemonSnapshot` (code)

The broker's `{name, pid, persist, detached}` became a daemon unit's
`{key, label, pids, policy.hold}`. Kabmo's `ProcDaemon` reader now maps `key`
to the service name, `pids[0]` to the pid, and `policy.hold` to the
`persist`/`detached` flags the card already drew, while still reading the old
fields from a session recorded before the pin. The `bash` service-launch
details (`{name, state, ready, timedOut, pid}`) are unchanged, so
`bashServiceOf` keeps working through the same reader.

The `proc://` text header also changed (`persist=… detached=…` became
`mode=persist|session|detached`), and a running job waiting for a spawn slot
now lists as `queued`. Kabmo reads the structured `details`, not the header,
and `jobTone` already treats an unknown status as muted.

### R99 — the `wait` ladder is two rungs: 5 s, then 4 minutes (code)

`WAIT_LADDER_MS` is now `[5_000, 240_000]`; the old five-rung ladder
(5 s / 10 s / 30 s / 60 s / 5 min) is gone. The sentence a timeout returns also
changed shape — `No reply within 5.0s. Nothing else left? Call \`wait\` again
right away: it then blocks up to 4m.` — but the window still ends the first
sentence, so `waitIdleOf` parses it unchanged. The constant is a reference for
the current pin; the card always labels the window omp states.

### R100 — `/handoff` is now a background compaction (no code)

`session.handoff(focus)` was replaced by `session.compact(focus, { mode:
"handoff" })`, and the RPC `handoff` command no longer refuses while a response
is in flight: it returns `{}` and leaves live turns running. Kabmo never calls
the RPC verb; `/handoff` and `/compact handoff` are forwarded as prompts, and
the text-mode handler runs the compaction. `manual_compaction_start` can now
arrive while `streaming` is true, which the fold already handles — `compacting`
stays true until `_end`. `handoff` stays in `CONVERSATION_MOVING_COMMANDS`
because the compaction still rewrites the transcript a side question
snapshotted.

### R101 — cache-warming events name their method (no code)

`cache_warming_start`/`_end` gain a required `method` (`prewarm` | `replay`).
Kabmo lists both frames as deliberate no-ops in `transport-frames.ts`, so the
new field never reaches a surface.

### R102 — custom messages can be excluded from model context (no code)

A `custom` message may carry `excludeFromContext: true`; omp renders and saves
it but never sends it to the model. Kabmo's transcript reads the message, not
the flag, so the row still appears.

### R103 — six settings rows, one default flip (schema only)

New rows: `providers.cacheWarmingStrategy` (auto/keepalive/compact),
`providers.cacheWarmingCompactPercent`, `providers.cacheWarmingCompactTokens`
(providers / Protocol), `task.crossInstance` (tasks / Subagents),
`mcp.evalNamespaces` and `mcp.builtinTransforms` (tools / Discovery & MCP).
`composer.predictions` now defaults to `true`; Kabmo has no prediction surface,
so the row is editable and nothing reads it. `task.enableLsp` is relabelled
"LSP Edit Checks in Subagents" and now gates only formatting/diagnostics — the
`lsp` tool is always available to subagents. Four descriptions change
(`providers.cacheWarming`, `tools.intentTracing`, `task.isolation.backend`,
`ovnfs.path`).

### R104 — tool-call intent tracing is off by default in RPC (no code)

`tools.intentTracing` is unset by default in print, RPC, ACP and SDK sessions,
so a new session's tool calls carry no `i` intent. Kabmo already treats an
absent intent as an absence: the job row falls back to its label and the tool
card draws no intent line. The setting remains editable for an operator who
wants it back.

### R105 — an `ask` timeout with a required field empty is no answer (no code)

The result is `details: { answers: [], timedOut: true }` and the text "The ask
timed out before the user answered its required fields; no answer was given."
Kabmo's card already renders unanswered questions and reads `timedOut`; the
text has no JSON, so the fallback parser returns no answers rather than
inventing one.

### R106 — host-side changes (no action)

The unified per-user daemon (and `omp ps --json`'s `{daemon, reports}` shape —
Kabmo never runs `omp ps`), built-in MCP transforms and eval namespaces,
cross-instance task discovery, Tern live cards, the `btw` draft mode, the
`bash` `notify` option and `excludeFromContext` on bash/eval messages, the
`read` binary-resource backing file, grep's notebook projection and gitignored
hint, the `todo` active-phase selection, the `yield` schema/result changes,
`/restart` re-execing through the launcher, the `--continue` breadcrumb rule,
the commit/hook fixes, the browser/computer fixes and the LSP inotify pruning.

## 19.0.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R97 | spill is `local://<id>.log` | reader probes `<id>.log`, falls back to `<id>.<kind>.log` | `artifacts.server.test.ts` reads both layouts |
| R98 | `proc://` reports a `UnitSnapshot` | `daemonOf` maps `key`/`pids[0]`/`policy.hold`, keeps legacy fields | `proc.test.ts` pins the 19.0.0 shape |
| R99 | wait ladder is 5 s / 4 min | constant and comments updated; parser unchanged | `wait-idle.test.ts` pins the 19.0.0 sentence |
| R100 | `/handoff` is background compaction | none needed; fold already handles the pair | 74 commands / 301 definitions; `handoff` still conversation-moving |
| R101 | cache-warming `method` | none needed; frames are deliberate no-ops | `transport-frames.ts` lists both |
| R102 | `excludeFromContext` | none needed; display is unchanged | custom message still renders |
| R103 | six rows, one default flip | schema regenerated | 638 settings / 477 entries; `omp:schema:check` passes |
| R104 | intent tracing off in RPC | none needed; absent intent already handled | `job-progress.ts` falls back to the label |
| R105 | empty-answer ask timeout | none needed; card renders unanswered | `parseAskResult` returns no answers |
| R106 | host-side changes | none needed | roles, tool names and slash registry identical |

# omp 19.0.1 adoption (2026-11-20)

The pin moved **19.0.0 → 19.0.1**, a patch release. No breaking change: the RPC
wire is byte-identical (74 commands / 301 definitions), every settings domain is
byte-identical (638 settings / 477 entries, `omp:schema:check` passes on the
regenerated file), and `MODEL_ROLES`, the 29 builtin tool names and the slash
registry did not move.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@19.0.0` and `@19.0.1` (plus `pi-tui`,
  `pi-utils`, `pi-natives`) into temp trees, then `diff -rq` over `src/` — 27
  entries differ (26 changed, 1 added: `utils/stream-newlines.ts`).
  `rpc-wire.schema.json` compared whole: identical.
- The schema generator run against the pinned 19.0.1 produces 10 tabs / 477
  entries, byte-identical to the file in the tree.

## Findings

### R107 — Linux session leases are OFD locks, not `flock` (code)

Upstream replaced the abstract-socket lease on Linux with an
open-file-description lock on `<session-owners>/<id>.lock` (`pi-utils/src/
file-lock.ts`, `pi-natives` `FileLock`). The file existing is not the fact that
matters: **Linux keeps `flock(2)` and record locks in separate spaces**, so the
probe Kabmo used (`flock(LOCK_EX|LOCK_NB)`) acquires successfully while another
omp holds the OFD write lock, and answers "free". Measured in a Linux container
(bun 1.4.4, 2026-11-20) with a second process holding the lease:

```
flock says held? false
ofd getlk l_type: 1 => held? true      # F_WRLCK
free: flock held? false  ofd l_type: 2 # F_UNLCK
```

`lease-flock.server.ts` therefore became `lease-probe.server.ts`: `flock` on
macOS (unchanged), `F_OFD_GETLK` on Linux — a query, so it no longer takes the
lock it is asked about. `holdLeaseForTest` takes the same primitive per platform,
so the test's second holder is a holder omp would recognise. A 32-bit Linux
`struct flock` is a different layout and is refused (`null`, "cannot answer")
rather than guessed at.

The guard was already blind on Linux before this release (19.0.0 wrote no file
there at all), so this is the release that makes the fix observable.

### R108 — the ownership lease survives a missing session directory (no code)

`--resume <id>` under `--mode rpc`/`rpc-ui`/`acp` no longer fails at start when
the session's recorded directory is gone: protocol modes are handed
`keepSessionInPlace` instead of a move prompt, so the session opens where it is
stored with the launch directory as its working directory. Kabmo passes
`--resume <file>` (an absolute path, which `SessionManager.open` takes directly
and never prompts on), so the affected path was never reachable from a Kabmo
child; a `--resume <id>` run outside Kabmo now starts instead of exiting.

### R109 — `snapcompactShape` is a per-model `models.yml` field (no code)

`snapcompactShape` (`{variant, frameSize}`) is accepted on a `models.yml` model,
on `modelOverrides.<id>` and on an extension `registerProvider` model, and
travels through `custom-models.ts`/`model-patch.ts` into the registry. Kabmo's
only `models.yml` writer touches `maxTokens` and `thinking` through `setIn`, so a
value written by omp survives a round trip, and `models-validation.ts` ignores
unknown model keys exactly as omp's schema does.

### R110 — a `\r\n` split across PTY reads no longer adds a blank line (no code)

`bash-executor.ts` and `bash-interactive.ts` now feed chunks through a
`StreamNewlineNormalizer` instead of a per-chunk `replace(/\r\n?/gu, "\n")`,
which could not see a `\r` and its `\n` in two different reads. Kabmo renders the
`bash` tool's text verbatim; the minimize `details` record is unchanged.

### R111 — host-side and TUI fixes (no action)

`^model` mentions in queued messages (`steer`/`follow_up`, ACP steering,
extension `sendUserMessage({deliverAs})`) expand instead of reaching the model as
literal text, and the "`m<N>` now available" notice is no longer repeated per
queued message; `/loop` and `/goal` wait for a yielding run's background jobs;
gateway-advertised input modalities and output caps are read during discovery,
and a `transport: pi-native` provider skips the provider's own model discovery
(keeping the bundled and cached models); the first turn after a compaction no
longer carries a spurious cache-miss marker; plan review measures "approve and
keep context" against the tier in the slider; `/session` reports the `local://`
directory and `/copy local` copies it; the browser relay degrades instead of
dying without the `downloads` permission; a plugin manifest with a non-string
`extensions` entry loads its valid entries instead of throwing; the Windows
shell `dirname` builtin and Windows bash minimizing are fixed; a session lease
probe of a directory nobody created yet answers instead of throwing; native dock
order and the bundled `omp://tools` docs moved.

## 19.0.1 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R107 | Linux lease is an OFD lock | `lease-probe.server.ts` asks `F_OFD_GETLK` on Linux, `flock` on macOS; rename + callers updated | `ownership.server.test.ts` passes on macOS and in a Linux container (14/14, incl. the detached foreign-holder case) |
| R108 | `--resume` survives a missing cwd | none needed; Kabmo passes a file path | `--resume <file>` unchanged in `rpc/constants.ts` |
| R109 | `snapcompactShape` | none needed; Kabmo writes `setIn` keys only | `models-validation.test.ts` ignores unknown keys |
| R110 | split `\r\n` in PTY output | none needed; text is rendered verbatim | `details` shape unchanged |
| R111 | host-side/TUI fixes | none needed | wire, roles, tool names, slash registry, settings identical |

# omp 19.1.0 adoption (2026-11-21)

The pin moved **19.0.1 → 19.1.0**, a BREAKING release upstream. The RPC wire
goes 74 → 77 commands and 301 → 308 definitions, the settings panel 638 → 643
rows / 477 → 482 entries, and `xd://` tool devices are replaced by bash tool
commands. `MODEL_ROLES`, the 29 builtin tool names and the slash registry did
not move.

## Method

- `npm pack @oh-my-pi/pi-coding-agent@19.0.1` and `@19.1.0` (plus `pi-tui`,
  `pi-utils`, `pi-natives`) into temp trees, then `diff -rq` over `src/` — 342
  entries differ (10 added under `src/binja`, `src/mcp/host`, `src/tools/
  tool-commands.ts`, `src/internal-urls/help-protocol.ts`, the browser relay's
  native host, the transcript index).
- `rpc-wire.schema.json` compared whole and as a set: 3 commands added
  (`abort_and_deliver_queue`, `resume`, `get_model_picker`), 7 definitions added
  (`AbortAndDeliverQueueResult`, `DataUiResponse`, `FormUiRequest`,
  `GetModelPickerParams`, `ModelPickerResult`, `ModelPickerRole`,
  `ModelPickerRow`), plus additive fields on `set_model` (`thinkingLevel`,
  `role`), `set_thinking_level` (`ConfiguredThinkingLevel`, so `auto` is
  accepted) and `RpcSessionState` (`configuredThinkingLevel`,
  `thinkingLevels`).
- The schema generator run against the pinned 19.1.0 produces 10 tabs / 482
  entries, byte-identical to the file in the tree (`omp:schema:check` passes).

## Findings

### R112 — the `ask` tool now sends its form as ONE `method:"form"` frame (code)

`RpcExtensionUIContext` gained a real `formDialog` member
(`modes/rpc/rpc-mode.ts`, `requestRpcFormDialog`), and `tools/ask.ts` prefers it
over `askFieldByField`. The consequence is a WIRE change, not a cosmetic one:
the form arrives as

```
{ type: "extension_ui_request", id, method: "form", html, timeout? }
```

with no `title` and no `questions`, and is answered by ONE
`{ type: "extension_ui_response", id, data }` whose `data` is validated against
the form omp parsed (`parseFormDialogResponse`): an unknown key, a value no
enabled option carries, an array where a single string is expected (or the
reverse), and a missing `required` field each THROW, which cancels the dialog
and leaves the run parked. The frame is also size-checked against
`frameEncoder.maxIntactFrameBytes` before it is sent, so a form that does not fit
never reaches the host at all.

Kabmo listed no `form` method anywhere. `ANSWERABLE_UI_METHODS` decides BOTH
halves of the bridge (the server's `PendingUiDialogs`, so a reattaching client is
offered the request, and the client's dialog queue), so the frame was dropped by
both: nothing rendered, the agent stayed blocked, and a reload could not recover
it. Fixed with the bump:

- `form` is an answerable method (`shared/lib/omp/dialog-methods.ts`).
- `ExtensionUiDialogRequest` carries `html` (and `title` became optional — a
  `form` frame has none), and `ExtensionDialogResponse` gained `{ data }`.
- `splitAskFrames` claims the frame by its `html`, the exact string the tool
  call's arguments carry, falling back to the single open ask when a child
  normalizes the HTML on the way out. It is never modal material, exactly like
  the grouped `ask` frame; a form no ask raised (an extension's own
  `formDialog`) is drawn inline as an orphan.
- `FormDialog` draws the whole form with one Submit, and `buildFormData`
  (`shared/lib/chat/ask-form/data.ts`) builds the reply: labels are mapped back
  to the form's own `value` attributes, a disabled option is dropped, a
  checkbox group/multi-select submits an array while every other choice submits
  one string, "Other" text joins a group as an extra entry and stands in for a
  single choice, and a `required` field left empty names its question instead of
  sending a frame omp would refuse. Submit stays disabled until the payload is
  valid, because a refused reply is a parked run, not a validation message.

The parser also gained what the validation needs: `required` on `AskQuestion`
(merged across a radio group, as omp does) and `disabled` on `AskOption`.

### R113 — `resolve`/`reject`/`propose` are bash tool commands (code)

`src/tools/xdev.ts` is gone; `src/tools/tool-commands.ts` replaces it. A
discoverable tool is unmounted from the request and installed as a bare command
of the embedded shell, so:

- `resolve "<reason>"` / `reject "<reason>"` / `propose <slug>` (and
  `report_issue`, `lsp`, `ast_edit`, MCP tools) run through `bash`;
- `<tool> --help` prints usage derived from the tool's JSON schema;
- each invocation is recorded on the result as
  `details.toolCommands[] = {tool, mode: "help" | "execute", exitCode, args?,
  inner?}`, `inner` being the wrapped tool's own result details;
- `read xd://<tool>` (the device listing and docs) is gone; doc topics moved to
  `help://<tool>/<topic>`;
- `tools.xdev`, `tools.xdevDocs`, `tools.xdevInlineDevices` and
  `tools.xdevNotices` became `tools.commands`, `tools.commandDocs`,
  `tools.commandInline` and `tools.commandNotices` (omp's own migration deletes
  the old keys, so a panel still writing them edits nothing).

A proposal decision therefore arrives as a `bash` call, and Kabmo's panels read
only `details.xdev` — which no longer exists. Without a fix the `resolve` card
would have drawn a terminal console over the decision, the `ast_edit` card lost
its staged diff and paths, the `lsp` card lost `action: "capabilities"`, and the
MCP card lost its parsed arguments.

`shared/lib/chat/tool/tool-commands.ts` owns the reading: `isSoleInvocation`
mirrors omp's own rule (the line starts with the tool word and carries no pipe,
redirect, substitution, compound separator or background job outside quotes), so
a call that IS one tool command renders as that tool, while a script that
happened to invoke one keeps its terminal card. `Resolve`, `AstEdit`, `Lsp`,
`Mcp`, `toolPanelKind`, `resolveToolKey` and the activity phrase
(`tool-verbs.ts`) all read it; the `xd://` shapes stay supported because a
session recorded before the pin still carries them.

### R114 — the preview reminder names the command, not the device (code)

`prompts/system/resolve-device-reminder.md` became `resolve-reminder.md`, and its
text is now `run \`resolve "<reason>"\`` (with `bash`) or `call \`resolve\``
(without). `SystemNotice` recognised the old reminder by the literal
`xd://resolve`, so the new wording fell through to a generic notice row.

### R115 — `help://` replaces `xd://` for tool docs (code)

`read xd://<tool>` (listing) and `read xd://<tool>/<topic>` became
`read help://<tool>/<topic>` (`internal-urls/help-protocol.ts`,
`tools/doc-topics.ts`). The doc-read path (`registry.ts` `xdDocPath`) accepts
both schemes: the new one is what the pin emits, the old one is what a stored
transcript carries, and both must render as prose rather than as a code block.

### R116 — additive RPC commands and model selectors (no code)

- `abort_and_deliver_queue` aborts the run and continues it with the queued
  input; Kabmo's Stop is `abort` and its queue is its own, so nothing calls it.
- `resume` continues the agent (the TUI's `.` shortcut); no Kabmo surface.
- `get_model_picker` returns omp's own picker rows; Kabmo's picker is its
  catalog (`/api/models`), so adopting it would be a second source for one fact.
- `set_model` takes optional `thinkingLevel` and `role`; Kabmo sends the pair
  only and applies the level with `set_thinking_level`, which still works.
- `set_thinking_level` now takes `ConfiguredThinkingLevel`, so `auto` is a valid
  value. Kabmo already treats `auto` as "leave omp alone" and never sends it
  (`actions.ts`, `deferred-model.ts`, `queue/payload.ts`), which stays correct.
- `RpcSessionState` gained `configuredThinkingLevel` and `thinkingLevels`;
  Kabmo reads `thinkingLevel` and the model's own ladder, so nothing changes.

### R117 — `tools.commands` mounts MCP tools too (no code beyond R113)

The MCP panel is reached through `details.toolCommands[].tool` starting with
`mcp__` (handled in R113); omp's own MCP host move (`mcp.shared`,
`mcp.idleStopMinutes`, the daemon module) is not adopted — Kabmo never manages
MCP servers, it only renders what a session ran.

### R118 — the first JOB wait in a top-level session skips the 5 s floor (no code)

`wait.ts` takes the top rung on the first job wait when `endTurn` is set (the
interactive top-level session), because an early return there can only end its
turn. Kabmo parses the window from omp's sentence (`No job finished within …`),
never from the rung index, so the card's `idle 4m` label follows without a code
change; only the doc comment on `WAIT_LADDER_MS` moved.

### R119 — settings the panel gains and loses (schema)

Added: `tools.commands`, `tools.commandDocs`, `tools.commandInline`,
`tools.commandNotices`, `pty.notify`, `mcp.shared`, `mcp.idleStopMinutes`,
`edit.magic.model`, `binja.installDir`, `binja.python`, and `binja` as a
`disassembler.backend` value (never chosen by `auto`). Removed:
`tui.completeScrollback`, `tools.xdev*`. `edit.mode` gains `magic`.

### R120 — host-side, TUI and model-facing changes (no action)

Archive full-text search and `archive.search` semantics, extension provider
overrides (`stream`/`generateImage`/`webSearch`/`discoverModels`/`rules`), MCP
2026-07-28 and the native browser-relay host (Kabmo runs no
`omp browser-relay`), collab session controls, the `magic` edit mode's own
prompts, `pty.notify`, job-stream FILES in `proc://<id>/streams` (Kabmo reads
pipes; the file rows are additive text), `parentToolCallId` on extension tool
events, approval records in session files, transcript search indexing,
selective-commit attribution, Spotlight shaping, TTSR evaluation timing, retry
visibility, `--plan` argument parsing, `/usage` lock handling, iCloud/Drive
access, and the browser/computer fixes.

## 19.1.0 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R112 | `ask` form is one `method:"form"` frame | `form` added to `ANSWERABLE_UI_METHODS`; `html`/`{data}` on the wire types; `splitAskFrames.formByTool` claims by HTML; `FormDialog` + `buildFormData` build the reply; `required`/`disabled` threaded through the parser | `ask-frames-form.test.ts` (14 tests: claim, orphan, re-indented fallback, value mapping, Other text, required, disabled, empty payload); `tsc` clean |
| R113 | `resolve`/`reject`/`propose` are bash tool commands | `shared/lib/chat/tool/tool-commands.ts`; `Resolve`/`AstEdit`/`Lsp`/`Mcp`, `toolPanelKind`, `resolveToolKey`, `tool-verbs.ts` read `details.toolCommands[]`; extension wording updated | `tool-commands.test.ts` (10 tests incl. every non-sole shape); `bun test extensions/kabmo-modes` 72/72 |
| R114 | preview reminder wording | `SystemNotice` accepts the `resolve`/`reject` spelling alongside `xd://resolve` | `tsc`; notice path covered by the existing reminder tests |
| R115 | `help://` doc topics | `xdDocPath` accepts `help://` and `xd://`; `card-header` hides both as transport | `tsc`; `Read.test.ts` doc-read cases unchanged |
| R116 | additive RPC commands | none needed; Kabmo calls none of them | wire diff: 3 commands / 7 definitions, all additive |
| R117 | MCP through tool commands | covered by R113 (`mcp__` → MCP panel) | `tool-commands.test.ts` |
| R118 | first job wait skips the floor | none needed; the window is parsed from prose | `wait-idle.ts` comment; `wait-idle.test.ts` unchanged |
| R119 | settings added/removed | schema regenerated (643 settings / 482 entries) | `omp:schema:check`; `schema-releases.test.ts` pins the new ids and asserts the old ones are gone |
| R120 | host-side/TUI fixes | none needed | wire, roles, tool names, slash registry diffed |

# omp 19.1.1 adoption (2026-11-23)

The pin moved **19.1.0 → 19.1.1**, a patch release by wire and by panel: the
RPC schema is byte-identical, the settings registry gains one net row, and
`MODEL_ROLES`, the 29 builtin tool names, the slash registry and pi-tui's
`SETTING_TABS` did not move.

## Method

- Both versions provisioned with `bun add @oh-my-pi/pi-coding-agent@<v>` into
  `~/.cache/kabmo/omp-schema/{19.1.0,19.1.1}`, then `diff -rq` over `src/`:
  **110 entries differ** — 104 changed, 5 added
  (`edit/magic-{apply-feedback.md,calls.ts,tools.ts}`,
  `prompts/tools/ask-split-radio-groups.md`, `prompts/tools/wait-idle-fork.md`),
  1 removed (`edit/magic-lines.ts`).
- `rpc-wire.schema.json` compared whole and by sha256:
  `187849c4202ccac47ceabd612a4a3570d806e1ec4ec2be8d616237d166a929ba` in BOTH
  trees — 77 commands and 308 definitions, 0 added, 0 removed, 0 changed.
- `src/tools/builtin-names.ts`, `src/config/model-roles.ts` and pi-tui's
  `src/overlays/settings-defs.ts` are byte-identical; the slash-command names
  (89 specs, 47 TUI-only) are the same set.
- The schema generator run against the pinned 19.1.1 produces **10 tabs / 644
  settings / 483 panel entries** (was 643 / 482). `omp config list --json`
  answers 644 keys and **0 of the 483 merged rows are rejected**.
- Measured on the installed 19.1.1: `omp config get computer.takeover` →
  `fallback`, `omp config get computer.backgroundFallback` →
  `Unknown setting: computer.backgroundFallback`, `omp config get todo.backend`
  → `native`.

### R121 — `computer.takeover` replaces `computer.backgroundFallback`, `todo.backend` arrives (schema)

`computer.backgroundFallback` (`takeover` | `refuse`) became
`computer.takeover` (`fallback` | `foreground` | `always` | `refuse`, default
`fallback`). omp's own migration (`config/settings.ts`) carries a stored
`refuse` over and drops everything else, because the old `takeover` IS the new
default. `todo.backend` is the string that names an extension's todo backend
(`native` keeps the list in the session); it carries `options: "runtime"`, a
list only omp can enumerate at runtime, so `RowEditor` renders it as a text
field exactly like `theme.dark`, `theme.light` and `composer.shape`. Nothing in
Kabmo named the old key — `rg backgroundFallback` matched the schema file only —
so the regenerated schema is the whole change.

### R122 — the split-radio refusal is omp's guard, ahead of every host (no code)

`tools/ask.ts` now refuses a fieldset whose radios each carry their own `name`
(HTML then submits a preselected option beside the user's pick as a second
answer) with the `ask-split-radio-groups.md` text. The guard sits after the
named-control check and **before** `context.ui`, so it applies to Kabmo's
`method:"form"` host too, not just the field-by-field walk. It answers a plain
tool RESULT — no `isError`, `details: { answers: [] }` — with the offending
fieldsets named. Kabmo's ask card already degrades that shape to
`FallbackOutput` (`questions.length === 0`), so omp's sentence is what the
timeline shows; Kabmo never authors a form, so nothing here can produce one.
The matching `prompts/tools/ask.md` addition teaches the model one `name` per
question.

### R123 — background job labels collapse before they are bounded (no code)

`bash.ts` no longer slices the label inline; `formatAsyncJobLabel`
(`async/job-manager.ts`) runs the command through `collapseCommand` and then
`truncate(…, 120, "...")`. The 120-character cap is unchanged, so the `wait` and
`proc://` cards draw the same field — a multi-line command now reads as one
line instead of a label carrying its newlines.

### R124 — a `model_change` entry can name an upstream route (no code)

`appendModelChange` now writes `formatModelStringWithRouting(targetModel)`, so a
model pinned to a gateway route (openrouter / vercelAIGateway compat) records
`provider/model@upstream`; 19.1.0 wrote `provider/model`. Kabmo splits the
recorded value at the FIRST `/`, so `modelId` keeps the `@upstream` tail.
Consequences, both measured against the 19.1.1 binary and `omp models --json`:

- the three Kabmo consumers that rebuild a selector — BTW's side question, the
  goal auditor's model and the `/rename` title overlay — pass
  `${provider}/${modelId}`, which is the exact routed selector omp resolves
  (`resolveExactModelIdentity`). Dropping the tail would name a different model.
- the composer's adoption match (`matchModel` against the catalog) finds no row
  for a routed id, because `omp models --json` emits plain `provider/id` rows
  (measured: 0 selectors contain `@`). The guard is `if (match)`, so the
  composer keeps its current selection instead of switching.

That path is only reachable when routing is pinned in omp's own config, which
Kabmo's pickers never write, so no code changes here.

### R125 — host-side, TUI and model-facing changes (no action)

`/wt` runs the worktree's `post-checkout` hook; the opt-in `tree` status segment;
`pi.registerTodoBackend()` with `todo.backend`, the `phasesChanged` mirror and
the v3 startup-deferral cache; a `pi-native` gateway's discovered models;
`computer.takeover`'s new modes and its settings dialog text; `column` as a shell
builtin; the native shell Rust API storing indexed variables as `IndexedArray`
(BREAKING upstream, extension-rust API only); RPC shutdown disposing the local
MCP host; restored sessions reporting jobs whose outcome is unknown; the
exit-diagnostics tail index and empty-stop retry logging; routed-model equality
in prewalk/plan/retry/cycling; the tool-command host check when `bash` is
replaced by an extension; `ask`'s headless fork; `read`'s line-number prompt
variable; eval's documented 30 s deadline and its `agent://` ids in `wait()`;
and the format-on-write, selective-commit, Spotlight, TTSR, browser, X/YouTube
scraper, `/usage` lock and first-run-warning fixes — host-side, TUI or
model-facing.

## 19.1.1 outcomes

| # | Finding | Action | Verification |
|---|---|---|---|
| R121 | takeover row replaces the background fallback; `todo.backend` added | schema regenerated (644 settings / 483 entries); `schema-releases.test.ts` pins both ids and asserts `computer.backgroundFallback` is gone | `omp:schema:check`; `bun test src/shared/lib/omp` 580 pass; 0/483 rows rejected by `omp config list --json` (644 keys); live `omp config get` shows `fallback` / `native` / `Unknown setting` |
| R122 | split-radio refusal precedes the host branch | none needed; the result renders through `FallbackOutput` | guard position read in `tools/ask.ts`; ask card's `questions.length === 0` path |
| R123 | job labels collapsed then bounded | none needed; the cap is still 120 | `formatAsyncJobLabel` call sites; label drawn verbatim |
| R124 | `model_change` may carry `@upstream` | none needed; every forwarder passes the exact selector | `omp models --json` has 0 routed selectors; `splitUpstreamRouting` grammar read |
| R125 | host/TUI/model-facing fixes | none needed | wire sha256, roles, tool names, slash registry, tabs and `settings-defs.ts` byte-identical |

## 19.2.0 outcomes

### R126 — the settings generator's tab metadata left pi-tui (code)

The rebuilt terminal UI (`@oh-my-pi/pi-tui` on the host's own renderer) no
longer ships a settings surface. `src/overlays/settings-defs.ts` — where the
generator read `SETTING_TABS` and `TAB_METADATA` — is gone, so the import
answers ENOENT and the schema gate fails before it can generate. The order now
lives beside the setting types in
`pi-coding-agent/src/config/settings-defs.ts`, and each tab's label in the page
metadata the new settings window reads
(`src/ui/overlays/settings/pages.ts`, `SETTINGS_PAGES`). `readTabs` imports both
from the package dir; the generated file's `tabs` array is byte-identical
(10 tabs, same labels and group order).

### R127 — the `ask` form stopped enforcing field rules (code)

`parseFormDialogResponse` (`modes/rpc/rpc-mode.ts`) dropped its `fieldError`
pass: `required`, `pattern`, `min`/`max`, `minlength`/`maxlength`, `email` and
`url` are no longer checked, and its comment now says so outright. The rebuilt
TUI dialog flags a broken answer as you type and still submits, so the model can
reply to the question instead of the user satisfying a control. Kabmo mirrored
the OLD contract: `buildFormData` returned `{ missing }` for every empty
`required` control and the card disabled Submit, which would park a form omp now
accepts forever. The rule is removed end to end (`shared/lib/chat/ask-form/`),
an unanswered control is simply absent from `{ data }`, and the structural rules
omp still enforces remain: unknown key, disabled option, array-vs-string, and at
least one entry (an empty object still throws). `FormDialog` keeps Submit
disabled only for the empty-object case, and its mounted test now expects a
partly answered form to submit.

### R128 — `BashResult` names the state a command left behind (no code)

Two ADDITIVE leaves: `movedCwd` (`true` when the command ended in another
directory than it started in, so the next call starts in its own cwd) and
`errexit` (`true` when it ended with `set -e` on, so the next call starts with
it off). Kabmo never reads either; the result TEXT already carries
`Reset before the next call: cwd → …, set -e off.`, which the Bash card renders
verbatim. The wire stays at 77 commands / 308 definitions.

### R129 — host-side, TUI and model-facing changes (no action)

The extension/hook/custom-tool UI migration to the host pi-tui (Kabmo's only
extension API use is `ctx.ui.notify`), `--no-tools` restricting the roster,
eval-defined tools off by default (`eval.tools.enabled`), cross-instance agent
messaging on by default (`task.crossInstance`), prewalk escalation
(`prewalk.auto: escalate`, `prewalk.autoTarget: "@initial"`), OpenRouter-backed
model discovery, the archive evaluation APIs, daemon-coordinated
`providers.maxInFlightRequests`, config stat-polling at 500 ms, an interrupt
that carries queued input backgrounding a running bash/eval (`detachTools`),
rewind branching into a new session, `--continue` resuming the newest unopened
session, the TUI Vim additions and the removed `fileToUri`/`uriToFile`/
`EquivalentUriMap` LSP utils (nothing in Kabmo imports them) — host-side, TUI or
model-facing.

| # | Finding | Action | Verification |
|---|---|---|---|
| R126 | tab metadata moved out of pi-tui | `scripts/omp-schema.mjs` imports `config/settings-defs.ts` + `ui/overlays/settings/pages.ts` | generator writes 10 tabs / 486 entries; `tabs` array unchanged |
| R127 | RPC form validation dropped all field rules | `buildFormData` no longer blocks `required`; card hint and tests updated | `ask-frames-form.test.ts` partly answered form sends; mounted `FormDialog` test submits with the required control empty |
| R128 | `BashResult.movedCwd` / `.errexit` | none; additive, text notice already rendered | wire diff 77 commands / 308 definitions, 2 added leaves |
| R129 | host/TUI/model-facing changes | none | roles, tool names, slash registry, tab labels identical; schema diff 644 → 647 settings / 483 → 486 entries |

## 19.2.1 outcomes

### R130 — `bash.reapBackground` arrives, but RPC never reaps (schema only)

The schema's `source` line moves to 648 settings and the panel gains ONE row,
`bash.reapBackground` (shell / Bash, boolean, default true), net +1. Its own
description ends with “off in RPC mode”: the reminder about processes a bash
call left running, and the session-end kill of `&` jobs, do not run under the
mode Kabmo speaks. The row is regenerated so the panel can still edit it
(`schema-releases.test.ts` pins type, tab, group, default and that sentence);
no code reads it.

The release's `o2ctl services add|ls|stop` shell command is a bash TOOL COMMAND
when services can launch, but omp runs it through its own handler rather than
the tool-command recorder, so it never appears in `details.toolCommands[]`.
Kabmo's Bash card renders its text as-is; `soleToolCommand` cannot misclassify
it, and no panel key names it.

### R131 — the queue-chip descriptions moved, the shape did not (no code)

`QueueState.liveSteered` and `QueueChip.text` now say that input the agent has
already taken leads the list until the transcript records it — live steering
inside the streaming response OR steering on its way into the next request. The
RPC schema keeps its 77 commands and 308 definitions, and the only three changed
lines are those descriptions. Kabmo's queue is its own SQLite table
(`queued_messages`), not omp's queue state, and no module reads `liveSteered`.

### R132 — host-side, TUI and model-facing changes (no action)

Session identity reaching every command's environment (`PI_SESSION_ID` and the
session-file path), `history://`'s budgeted transcript view and
`archive.transcript`, `agent://<id>/model` and `/effort`, Tern's image annotator
and collab links, fast-tier credential selection, the `agents`/`ovnfs` session
stamps, the rules-overlay rebuild fix, idle follow-ups after extension messages
or compaction, exhausted-goal budget preservation, LSP import ordering, checkout
containment for `..`-prefixed directory names, Copilot 1M ACP resume, extension
OAuth catalog modifiers rerunning on refresh, SVG/HTML embeds returning inline
on graphics terminals, and the shell/PTY descendant cleanup — host-side, TUI or
model-facing.

| # | Finding | Action | Verification |
|---|---|---|---|
| R130 | `bash.reapBackground` added; reaping is off in RPC | schema regenerated (647 → 648 settings / 486 → 487 entries); `schema-releases.test.ts` pins the row | `omp:schema:check`; `omp config list --json` answers 648 keys and `omp config get bash.reapBackground` returns `true` |
| R131 | queue-chip docs only; wire shape unchanged | none | wire diff 77 commands / 308 definitions, 0 added/removed/changed leaves, 3 description lines |
| R132 | host/TUI/model-facing changes | none | `BUILTIN_TOOL_NAMES` (29), `MODEL_ROLES`, the 89-spec slash registry and its 47 TUI-only names identical; tabs and `settings-defs.ts` unchanged |

## 19.3.0 outcomes

### R133 — the settings panel moves 648 → 659 settings and 487 → 499 entries (schema)

The release adds 18 rows and removes 6, net +12. `display.toolActivity`
(detailed / concise / hidden, default detailed) replaces the boolean
`display.hideToolActivity`; the fullscreen terminal brings `tui.screen`
(inline / fullscreen) plus `tui.copyOnSelect`, `tui.exitTranscript`,
`tui.fullscreenMouse`, `tui.scrollbar`, `tui.wheelLines` and
`tui.showLinkUrl`; the execution rows `wait.idleTimeout` (string, default
ladder), `find.timeoutMs` (20000), `compaction.handoffTimeoutSeconds` (0),
`images.questionRouting` (auto / active), `gitlab.enabled` (false),
`codexResets.expirySalvage`, `speech.cloud`, `startup.modelScopeNotice`,
`tier.devin` and `git.childRepoDiscovery` complete the list. Removed outright:
`commands.enableClaudeUser`, `commands.enableOpencodeUser`,
`providers.antigravityEndpoint`, `tools.speculativeExecution.enabled` and
`.maxInFlight` — no module named them, and the rows would be writes omp
refuses. Defaults moved with the release: `async.printWake` false → true,
`tools.commandNotices` true → false, `tui.titleSpinner` braille → centered (a
new value), `model.toolCallLoopGuard.exemptTools` gains `vibe_wait`.
`providers.fetch` drops `native`/`trafilatura`/`lynx` for `local`, and
`snapcompact.shape` renames `silver16-bw` to `cjk16-bw`; a stale panel would
offer a value the binary rejects.

### R134 — the RPC wire gains one command and four fields, all additive (no code)

77 → 78 commands and 308 → 312 definitions. `clear_context` takes no params,
answers `{ droppedCount }`, and fails with `session_busy` while a response
streams or a foreground bash/eval runs. The new definitions are
`ClearContextResult`, `LogoutAccountConnection`, `LogoutAccountLink` and
`SessionAiu`; existing results add `LogoutAccount.connection`,
`LogoutResult.signOutError`, `SessionStats.aiu` and `Usage.aiu` /
`Usage.aiuMissing`. The notification, session-event and server-frame
definitions are byte-identical. omp's `/clear` remains `handleTui`-only, so
Kabmo's guard still refuses it; `clear_context` is not adopted (Kabmo has no
clear-in-place action). `logout` still takes exactly `providerId`/`credentialId`
— the SDK's removed `disconnect` was never on the wire.

### R135 — `gitlab` is the 30th builtin, opt-in and drawn generically (phrase only)

`BUILTIN_TOOL_NAMES` goes 29 → 30 with `gitlab`, gated by
`gitlab.enabled: false`. Its args share `{ op, repo|mr|query }` with `github`,
so `tool-phrases.ts` maps the name to a `GitLab` stem and the same subject
joiner; the timeline draws it through `custom` (JSON) until a dedicated panel
exists. `MODEL_ROLES` is identical.

### R136 — three vendor providers arrive and two retire (census and glyphs)

19.3.0's auth rules add `kimi-code-global`, `arkanecloud` and `refuseless`, and
remove `google-antigravity` and `google-gemini-cli` outright. The import census
follows that set — a retired id is now importable as a custom provider, a new
one is recognised as the vendor's — and Kimi's global deployment folds onto
Kimi's mark. The glyph/alias for the retired slugs stays: old sessions and the
quota panel still resolve them.

### R137 — the TUI-only guard was missing `/local` (code)

Auditing the guard against 19.3.0's registry (90 specs, 41 `handleTui`-only, 46
names with aliases) found the set unchanged from 19.2.1 but one row never
present: `local`, which opens a `local://` file in `$EDITOR`. A typed `/local`
was forwarded to the model as literal text — the exact failure the table
exists to prevent. The row is added and pinned.

### R138 — the remaining breaks are host-side or already measured (no code)

- `bash` and eval `sh` no longer accept `cwd`; Kabmo's only bash RPC call is
  `{ type: 'bash', command }`, and a model's tool args are omp's schema.
- `logout` revokes at the provider and may return `signOutError`; the
  credential is removed regardless, and Kabmo's route already reports
  `remainingSource`. The new field is not surfaced.
- A `wait`'s top window now stretches to the prompt-cache lifetime less a
  minute, capped at 30m; the idle sentences Kabmo parses are unchanged and the
  parser reads the window from prose (a `29m` case is pinned).
- `bash` output notices are bracketed and shorter; Kabmo reads `details`
  (`wallTimeMs`, `exitCode`, `async`), never that prose.
- `omp models --json` adds a `compat` block; every Kabmo reader narrows its
  fields and ignores unknown keys.
- `auth.encrypt` is opt-in and seals omp's own `agent.db` credential store;
  Kabmo asks `get_login_providers` rather than reading that store. Other
  agents' config discovery was removed upstream; Kabmo reads those files
  itself.
- `/fast`, `/ultrafast` and `/computer` toggle with no argument and are
  executed by omp under RPC; `/ultrafast` is new text mode, not a TUI-only gap.

| # | Finding | Action | Verification |
|---|---|---|---|
| R133 | 18 rows added / 6 removed; three defaults, an array entry and two enums moved | schema regenerated (648 → 659 settings / 487 → 499 entries); `schema-releases.test.ts` pins the rows, removals and moved values | `omp:schema:check`; `omp config list --json` answers 659 keys with 0/499 panel rows missing; `omp config get` spot-checks (`display.toolActivity` detailed, `tui.screen` inline, `wait.idleTimeout` ladder) |
| R134 | `clear_context` plus additive usage/logout fields | none; `Usage` readers narrow their own fields and Kabmo never sends `clear_context` | structural wire diff: 77 → 78 commands, 308 → 312 definitions, frames byte-identical, `logout` params unchanged |
| R135 | `gitlab` joins the builtin roster | `tool-phrases.ts` gains the stem and subject; generic panel | `builtin-names.ts` diff; phrase test asserts `GitLab` and `mr_create g/p` |
| R136 | three vendor providers added, two retired | `VENDOR_PROVIDER_IDS`, Kimi's glyph alias and three display names updated | auth `_order.kdl` and per-provider rules diffed; glyph coverage test walks the new ids and pins `kimi-code-global` → `kimi` |
| R137 | `/local` was unguarded | `TUI_ONLY_SLASH_COMMANDS.local` added | `tui-only.test.ts` refuses `/local` and `/local main.log` |
| R138 | host-side and prose-neutral changes | none | `session-commands.ts` sends no `cwd`; `provider-logout.ts` sends no `disconnect`; wait ids and bash `details` unchanged; `models --json` readers narrow fields |
