#!/usr/bin/env bash
# Installs the pinned oh-my-pi (`omp`) CLI that every AI-backed bot workflow runs.
#
# The version is pinned on purpose: the bot's verdict is a contract (marker shape,
# label mapping) that is verified by these scripts, but its *judgement* comes from
# omp, and a newer omp can change how it reads a diff. A run must be reproducible
# from the repository alone, so the pin lives here rather than in a floating major.
#
# The install itself is three attempts of one global Bun install — GitHub's npm
# mirror and the platform-native package (`@oh-my-pi/pi-natives-linux-x64`) both
# flake under load, and a flake is not a review failure.
set -euo pipefail

if ! command -v bun >/dev/null 2>&1; then
  echo "::error::bun is not on PATH; the job must run oven-sh/setup-bun before this script" >&2
  exit 1
fi

# Pinned to the version Kabmo's RPC surface was measured against — the
# audit in docs/milestones/M02-omp-engine-adoption.md names which features each phase
# depends on, and the RPC verbs they use (steer, set_event_filter, isSettled)
# do not exist on the 18.3.0 this used to pin.
#
# 18.10.0 (2026-10-12) is a surface-identical step up from the 18.9.2 this pinned
# before, in both directions Kabmo reads: the RPC wire schema carries the
# SAME 67 commands and 283 definitions with nothing added, removed or changed,
# and `orderedSettings()` produces a byte-identical schema (548 settings, 413
# panel entries). What it does change is session IDENTITY — a session marked
# moved away now forks on resume, answering a new id and file — which is why
# `registerSpawnedSession` exists; see the audit for the measurement.
#
# 18.12.0 is what the committed schema was generated from, and the two MUST
# agree: the schema gate regenerates from the version this script installs, so a
# pin left behind reports a stale schema that is actually current. Measured at
# 18.10.0: `task.structured` is absent and `snapcompact.toolResults` /
# `task.softRequestBudget` differ, so the gate fails on a file that is in fact
# current — exactly what `948f9e4` left behind when it refreshed the schema from
# a local 18.10.3 without bumping this pin. The same drift repeated one version
# later in reverse: the pin stayed at 18.10.3 while 18.11.0 was installed, so CI
# (which installs the pin) stayed green over two rows — `providers.openai-codex.
# codeMode` and `.codeModeDirectTools`, removed upstream in 18.10.4 — that
# `omp config set` refuses with `Unknown setting`. A pin that disagrees with the
# schema's source of truth is the failure mode this comment exists to prevent.
#
# 18.12.0 (2026-10-18): the schema's `source` line moves to 554 settings. Its
# one RPC-wire addition is `narration` on a thinking block — which Kabmo
# already presents as answer text (`parseMessageBlocks`), so no RPC change was
# needed for it.
#
# 18.12.4 (2026-10-21): the schema's `source` line moves to 559 settings and the
# panel gains four rows (`advisor.continueSeverity`, `async.widgets`,
# `computer.backgroundFallback`, `tui.completeScrollback`), plus three
# description-only updates and one enum widening — `tools.approvalMode` gains
# `always-ask-cached` (18.12.3's "Ask and remember"). The composer's
# `APPROVAL_MODES` is deliberately still the three older values: that mode's
# distinguishing feature is `prompt.grants` (remember a file or a folder), which
# Kabmo's confirm dialog does not render — offering it would spawn a session
# whose prompts cannot do the thing the mode is named for. The settings row does
# carry it, because there the value goes straight to `omp config set`. Verified
# against `omp config list --json` (559 keys, every added or changed row
# present) and a wire-schema diff against 18.12.0 (283 definitions, 0 added, 0
# removed, 0 changed; `builtin-names.ts` identical).
#
# 18.12.6 (2026-10-22): the schema's `source` line stays at 559 settings and no
# row is added or removed; the only generated change is `providers.
# cacheRetention`'s `long` option, relabelled `Long (1h+)` with the wider TTL
# (18.12.5: OpenAI GPT-5.6+ Responses caches 12h). The RPC wire is unchanged
# again — 67 commands and 283 definitions, 0 added/removed/changed against
# 18.12.4 — and `builtin-names.ts` is byte-identical, so nothing Kabmo reads
# moved; the release is ACP-side (steering extension, `/mcp reauth`) and
# TUI-side (deferred extension loading), neither of which this bridge speaks.
#
# 18.13.0 (2026-10-27): the schema's `source` line moves to 562 settings and the
# panel gains ONE row, `async.printWake` (tools / Execution), plus the
# `power.sleepPrevention` description. `session.warnCost` / `session.maxCost`
# are new and carry NO `ui` block, so neither omp's own panel nor this schema
# offers them — and that is deliberate; a run that reaches the cap answers
# `prompt_error` with `code: "cost_cap"` and a self-explaining message, which
# Kabmo renders as-is. The RPC wire is unchanged for the fourth release running
# (67 commands, 283 definitions, 0 added, 0 removed) apart from three ADDITIVE
# definitions: `SessionStats.editRejections` (never read here), `PromptError.code`
# (above) and the BTW records' `images` — whose `title` also leaves the wire,
# which does not reach Kabmo because `/btw` is implemented on Kabmo's own tables.
# `builtin-names.ts` is byte-identical again. What this release DOES add is
# `wait` / `proc://` telemetry (`requests`, `cost`, `contextTokens`,
# `contextWindow`, `stage`), which Kabmo's job rows now draw — see R23 in
# docs/milestones/M02-omp-engine-adoption.md.
# 18.13.1 (2026-10-27): the schema's `source` line moves to 563 settings and the
# panel gains ONE row, `tools.restrictedFolders` (interaction / Approvals) — the
# folders where every read, write, edit, search or command asks in EVERY
# approval mode, `yolo` included, with no remembered grant and no session
# approval covering it. Its upstream condition (`restrictedFoldersNotProject`)
# hides the row when a PROJECT layer supplies the list, and `omp config list
# --json` carries no provenance — so this panel degrades to visible, exactly
# like `contextFiles.extra`'s row already does. The RPC wire is unchanged for
# the fifth release running (67 commands, 283 definitions, 0 added, 0 removed)
# and `builtin-names.ts` and `MODEL_ROLES` are byte-identical again. The
# release's other changes are TUI-side (`/pause` now reports draining turns and
# running jobs, fewer redraws during background subagent progress) or inside
# omp's own tools (a task subagent no longer receives AGENTS.md; an `ask` note
# names the option it belongs to) — none of which reaches a Kabmo surface.
# 18.14.0 (2026-10-29), carrying 18.13.2 and 18.13.3 with it: the schema's
# `source` line moves to 574 settings and the panel gains TEN rows —
# `display.advisorCollapsedLines`, `extensionHandlers.modeControl`,
# `extensionRenderers.assistantText`, `out.enabled`, `prewalk.from`,
# `prewalk.into`, `retry.rateLimitWalksChain`, `session.worktreeScope`,
# `task.file`, `tools.xdevNotices` — while `gc.autoCompress` stays out because
# upstream gives it no `ui` block. The RPC wire moves for the first time in six
# releases: 67 → 73 commands and 283 → 295 definitions, every one ADDITIVE
# (`navigate_tree`, `set_label`, `abort_branch_summary`, `dictation_start`,
# `dictation_stop`, `live_connect`; the `manual_compaction_*` and `dictation_*`
# events; `secret` on an `input` dialog). No existing command or payload Kabmo
# reads changed shape — `get_state`, `prompt`, `compact`, `set_model`,
# `set_event_filter`, `SessionState`, `PromptAck`, `ModelInfo`,
# `CompactionResult` and the approval frames are byte-identical.
# `builtin-names.ts` and `MODEL_ROLES` are identical again.
#
# Two upstream changes DO reach a Kabmo surface, each fixed with the bump:
#   - `/subagents` is a NEW alias of the TUI-only `/hub`. Kabmo's guard list is
#     keyed on names, so without the row the alias was forwarded to the model
#     as literal text (`tui-only.ts`).
#   - `manual_compaction_start`/`_end` are new frames. Kabmo folded only the
#     `auto_*` pair, so a `/compact` typed into the composer left `compacting`
#     false for the whole pass — a reset could kill it, and the session-file
#     caches were never dropped (`frame-fold.ts`).
#   - `input` dialogs can now carry `secret: true`. Kabmo rendered every input
#     as `type="text"`, which would print a password on screen
#     (`ExtensionUiDialogRequest` + both dialog renderers).
#
# Breaking upstream (measured, none reach Kabmo): provider-qualified model
# selectors must now be EXACT — `aihub-brisnets-jatis/deepseek-v4` fails with
# "Did you mean …" where 18.13.1 fuzzy-matched a sibling. Kabmo builds every
# selector it writes from `omp models --json` rows, so its own selectors are
# exact by construction; a stale stored value now fails loudly instead of
# silently running the wrong model. Custom tool loaders take `cwd` first (Kabmo
# ships none), and WebMCP moved to Chrome's native support (not used here).
#
# 18.15.0 (2026-11-01): the schema's `source` line moves to 579 settings and the
# panel gains FOUR rows — `providers.openai-codex.daybreak` (providers /
# Protocol), `task.perCallModel` and `task.perCallModelAllow` (tasks /
# Subagents), `title.refreshAfterPrompts` (tasks / Modes) — plus one new
# upstream condition, `perCallModelAllowNotProject`. That condition hides the
# allowlist row when a PROJECT layer supplies it, which `omp config list
# --json` cannot express (no provenance), so this panel degrades to visible
# exactly like `contextFiles.extra` and `tools.restrictedFolders` already do.
# The RPC wire grows by ONE command and TWO definitions, both ADDITIVE:
# `get_session_lease` + `GetSessionLeaseParams`/`GetSessionLeaseResult`.
# `RpcAgentEvent`, `RpcInbound`, `RpcServerFrame`, `RpcNotification`,
# `SessionState`, every approval frame and `builtin-names.ts`/`MODEL_ROLES` are
# byte-identical, and the TUI-only slash-command set is unchanged (41 names in
# both releases), so nothing Kabmo folds or guards moved.
#
# One upstream change DOES reach a Kabmo surface, adopted here: a background
# job's snapshot now carries `intent`, the model's own one-line purpose for the
# call that started it (omp 18.15.0 leads its own `/jobs` rows with it). Kabmo
# drew only `label` in the `wait` and `proc://` cards, so the purpose was
# dropped while the raw command stood in for it. Both cards now lead with the
# intent and keep the label beneath — see R39 in
# docs/milestones/M02-omp-engine-adoption.md.
#
# 18.16.0 (2026-11-02): the schema's `source` line moves to 582 settings and the
# panel gains THREE rows — `btw.inject` and `composer.predictionAlternatives`
# (interaction / Input), `hindsight.globalScope` (memory / Hindsight; upstream
# gates it on `hindsightActive`, which this panel already resolves). One new
# upstream condition arrives with the alternatives row, `composerPredictionsEnabled`
# (`composer.predictions === true`), and `isConditionMet` now answers it — the
# default arm would have shown a modifier row whose parent was off.
# The RPC wire is byte-identical: 74 commands and 297 definitions, 0 added, 0
# removed, 0 changed; `builtin-names.ts`, `MODEL_ROLES` and the 41 TUI-only
# slash commands are unchanged, so `tui-only.ts` needs no row.
#
# One upstream change DOES reach a Kabmo surface, adopted here: a `bash` result
# now carries `details.meta.minimized` when omp's shell minimizer rewrote the
# output, naming the filter, both byte sizes and the artifact holding the
# LOSSLESS original (a new `bash-original` kind). Kabmo rendered the compressed
# body as if the command had produced it — measured on a real child running
# `git --no-pager log` in a 60-commit repo: `inputBytes: 10970`,
# `outputBytes: 3905`, `artifactId: "0"`, and `[raw output: artifact://0]` at the
# end of the inline text. The card now states the rewrite and the artifact chip
# opens the original — see R45/R46 in docs/milestones/M02-omp-engine-adoption.md.
#
# Not adopted, deliberately: `btw.inject` (it drafts an `<inject>` steering block
# for omp's own Alt+I, a TUI keybinding; Kabmo's side panel has no inject path and
# the row stays editable because it is a real omp setting); `composer.predictions`
# and its alternatives row (ghost text is the TUI composer's, and Kabmo has no
# prediction surface); `hindsight.globalScope` (it widens what the MODEL may
# retain for Hindsight's backend — the same class as `task.perCallModel`).
#
# Not adopted, deliberately (18.15.0): `get_session_lease` (Kabmo already probes
# the lease with its own `flock` and resolves the holder pid, which RPC cannot
# name); `title.refreshAfterPrompts` (gated by `PI_NO_TITLE`, which rpc-ui sets,
# and Kabmo owns titling through its own `/rename` path); `task.perCallModel`
# (it grants a MODEL per subagent call, a capability Kabmo never requests).
#
# 18.17.0 (2026-11-06): the schema's `source` line moves to 602 settings and the
# panel gains TWELVE rows — `display.shellVisualization`, `tui.colorfulMarkdown`,
# `tui.motion`, `tui.maxFps`, `tui.spinnerInterval` (appearance / Display),
# `extensionRenderers.transcriptPresenters` and `spotlight.experiment.enabled`
# (tools), `magicKeywords.chillax` (interaction / Magic Keywords), `update.auto`
# (interaction / Startup & Updates), `ovnfs.path` and `task.workerThreads`
# (tasks), `providers.openaiResponsesWebsockets` (providers / Protocol).
# `textVerbosity` also moves its DEFAULT (medium → low) and `edit.mode` gains
# `none`, which removes the `edit` tool and keeps `bash`. No new `ui.condition`
# arrives this time, so `isConditionMet` needs no arm.
#
# The RPC wire keeps its 74 commands and gains one ADDITIVE definition
# (`LineRange`, referenced by the new `BashResult` fields) — 297 → 298, 0
# removed, 0 changed — and all 33 `RpcAgentEvent` variants, `builtin-names.ts`
# and `MODEL_ROLES` are byte-identical. The slash registry grows by `unpin`,
# which carries a text-mode `handle` (not `handleTui`), so it is NOT a TUI-only
# name and `tui-only.ts` needs no row; the 47-name TUI-only set is unchanged.
#
# Two upstream changes DO reach a Kabmo surface, each fixed with the bump:
#   - `wait` LOSES its 30-minute cap: `WAIT_MAX_MS` and the "Wait limit
#     reached" sentence are gone. A blocking wait now returns after a window
#     from a ladder — 5 s, 10 s, 30 s, 60 s, 5 min — that climbs across
#     back-to-back idle waits, and from the second rung on it appends a
#     `wait-idle.md` notice telling the model that waiting is not progress.
#     Kabmo's card stated the old ceiling and counted down to it (`0:07 left of
#     30:00`), so after the removal it claimed a budget omp no longer has
#     (`shared/lib/omp/session/wait.ts`, `panels/Wait.tsx`).
#   - `details.waited` is now an ARRAY: one wake returns every message queued by
#     then (`messageResult(senderId, waited: IrcMessage[])`). Kabmo parsed it
#     with `isRecord`, which refuses arrays, so both the message block and the
#     `message received` chip silently disappeared.
#   - every `bash` progress frame and its final result now carry
#     `details.trace`, the embedded shell's `ShellTrace`, emitted regardless of
#     `display.shellVisualization` (that setting only gates omp's own drawing).
#     Measured here: 40 output lines → 192 KB of frames against 19 KB on
#     18.16.0; a 40k-line result → 311 KB frames and 1.15 MB in total;
#     `seq 1 30000` → a 201 KB trace on the result alone, its `history` carrying
#     the output a second time. Kabmo has no shell visualization, so the field
#     is dropped before it reaches the transcript (`tool-results.ts`).
#
# Not adopted, deliberately (no Kabmo surface): the twelve rows are TUI-only
# (shell visualization, motion/fps/spinner, colourful markdown, transcript
# presenters, spotlight) or a MODEL capability (`ovnfs.path` changes what the
# agent does with separate checkouts, `task.workerThreads` how it schedules its
# own subagents). `update.auto` is omp's own updater running beside Kabmo's
# explicit `omp update`; both stay because neither can see the other's intent,
# and omp now refuses to update while another update is installing.
#
# 18.18.1 (2026-11-08), carrying 18.18.0: a release with NO settings move — the
# generator writes a file BYTE-IDENTICAL to the committed one (10 tabs / 602
# settings, 450 rows), and `omp config list --json` answers the same 602 keys.
# `spotlight.experiment.holdout`'s default moves 0.15 → 0.05 upstream, but it
# carries no `ui` block, so neither omp's panel nor this schema offers it. The
# RPC wire keeps its 74 commands and 298 definitions and gains three ADDITIVE
# leaves: `BashParams.excludeFromContext` and `ReadyEvent.
# supportsBashExcludeFromContext` (a `bash` run can be kept out of model
# context, like terminal `!!`). `builtin-names.ts`, `MODEL_ROLES` and the
# 89-spec slash registry (47 TUI-only names) are byte-identical, and every
# `RpcAgentEvent` variant is unchanged.
#
# Two behaviour changes DO reach a Kabmo surface, both adopted here:
#   - `display.shellVisualization` now GATES the shell trace: with it off, no
#     `details.trace` is produced or saved, where 18.17.0 emitted it regardless.
#     The default is still `true`, so the field arrives unless the operator turns
#     the row off; Kabmo has no visualization and drops it either way
#     (`shared/lib/omp/session/shell-trace.ts`).
#   - a leading `cd <dir>; …` is now hoisted into the working directory when
#     `<dir>` exists, and `details.cwd` NAMES the directory the command actually
#     ran in. Kabmo's Bash card already reads `details.cwd`, so the hoisted
#     directory now shows beside the command instead of nothing.
#
# Not adopted, deliberately: `excludeFromContext` (Kabmo has no first-party
# caller of the RPC `bash` command — the terminal panel and the Command Runner
# spawn their own children — so there is nothing to keep out of the model's
# context); the reworked compound-command approval matcher and `file-approval`
# (they change WHEN omp asks, and Kabmo renders whatever dialog arrives); the
# locale pin (`LANG`/`LC_ALL=C.UTF-8` for agent commands, which makes tool
# messages and sort order machine-independent); and the embedded-shell crash
# fixes (`grep -e`, a bare `[`, bytes that are not UTF-8) — those are the reason
# to take the release, not code to write.
#
# 18.18.3 (2026-11-09), carrying 18.18.2: the schema's `source` line moves to
# 604 settings while the panel stays at 450 rows — the two additions
# (`gc.strip`, `gc.stripAfterDays`) carry no `ui` block, so neither omp's panel
# nor this schema offers them, and only three descriptions change
# (`tui.mouse`, `mnemopi.dbPath`, `task.eager`). The RPC wire keeps its 74
# commands and gains ONE ADDITIVE definition (298 → 299), `ParentIrc`, carried by
# a steer from a parent agent. `builtin-names.ts`, `MODEL_ROLES` and the 89-spec
# slash registry (47 TUI-only names) are byte-identical.
#
# One upstream change DOES reach a Kabmo surface, adopted here: the `ask` tool
# takes one HTML `<form>` (`{ html }`) instead of `questions[]`, and answers with
# `details.answers[]` — `{ name, question, answer }` — plus `timedOut`. Measured
# on 18.18.3: the RPC host has no `formDialog`, so it walks the form's named
# controls one `select`/`input`/`editor` at a time, and `set_ask_dialog` no
# longer reaches the tool at all. Kabmo read `questions[]`, so every card would
# have gone blank and fallen back to raw text; `shared/lib/chat/ask-form/` now
# derives the questions omp does (own label, caption, legend, lone option, name)
# and `parseAskResult` reads the new details. The same data is echoed as
# `User answers:\n{json}` in the tool text, which is the fallback when the live
# `tool_execution_end` frame drops details.
#
# The fallback also became STRICTER: a `select` response must be a label omp
# OFFERED (`labels.indexOf`; a typed answer matches no index and cancels the
# whole ask). Kabmo hid the "Other (type your own)" row and sent typed text in
# its place, which 18.18.3 refuses; the card now sends the row itself and omp's
# follow-up `input`, titled with the same question, carries the text.
#
# Not adopted, deliberately: `ParentIrc` (a parent agent's IRC message on a
# steer — Kabmo runs top-level sessions and renders the model-facing envelope);
# `omp gc --strip` (omp's own storage maintenance, a CLI command Kabmo never
# invokes); overlapping-`bash` isolation (a second overlapping call now runs in
# a copy of the session shell; Kabmo reads the output, not the shell); the
# `sloppy` edit partial-apply and `logoutCredential`/`SessionStorage` API churn
# (host-side changes behind no RPC surface).
#
# 18.18.6 (2026-11-10), carrying 18.18.4 and 18.18.5: 18.18.5 is a catalog-only
# release (Claude Fable 5.2 / Mythos 5.2, Otari, the paused Google Antigravity
# provider) that Kabmo reads through `omp models --json`, so no code is coupled
# to it. The schema's `source` line stays at 604 settings and the panel at 450
# rows; ONE description changes (`lsp.enabled`, which now names the diagnostics
# and format-on-write it also gates). The RPC wire is byte-identical — 74
# commands, 299 definitions, 0 added/removed/changed — and `builtin-names.ts`,
# `MODEL_ROLES` and the 89-spec slash registry (47 TUI-only names) are
# identical, so nothing the bridge reads moved.
#
# Three upstream changes reach a Kabmo surface:
#   - a timed-out `wait` ends its sentence with the ladder's next rung —
#     `No reply within 5.0s; a back-to-back wait allows up to 10s.` — and a
#     job timeout is worded `No job finished within …`. Kabmo's idle parser
#     required the old trailing period, so both the card and the facts chip
#     would have lost the window (`shared/lib/omp/session/wait-idle.ts`).
#   - a settled job's result names HOW it was delivered ("delivered by this
#     wait", "handed over by this snapshot — this snapshot superseded its
#     queued completion push", "not auto-delivered … it had already finished
#     2m before this call"), and `JobSnapshot` gains `settledAtMs`. The lines
#     are model-facing and the field additive; the card already draws status,
#     span and intent from the same snapshot and ignores the rest.
#   - `todo append` without a phase now targets the in-progress task's phase,
#     then the first pending one, then the last phase, then a new `Tasks`
#     phase; 18.18.3 answered "Missing phase name". Kabmo parses the resulting
#     checklist from the tool text, so the successful shape needs no code.
#
# Not adopted, deliberately: the SDK's `PromptOptions.followUps` /
# `DroppedPrompt.followUps` and the usage reporters are host API with no RPC
# verb; `task` stops advertising a per-call `model` unless `task.perCallModel`
# is on (Kabmo never sets it, and a sent model is still refused);
# `lsp.enabled` now also gating write/edit diagnostics (Kabmo renders the
# result, not the server); and the session-file id repairs, `gc --strip`
# retention, MCP command-backed headers and the Tern/browser fixes are
# host-side with no RPC surface Kabmo reads.
#
# 18.18.9 (2026-11-11), carrying 18.18.7 and 18.18.8: the schema's `source`
# line moves to 608 settings and the panel gains FIVE keys while losing TWO
# (net +3 rows): the saved-reset auto-redeem switch is split per window.
# `codexResets.autoRedeem` becomes
# `autoRedeem5h` + `autoRedeemWeekly`, and `claudeResets.autoRedeem` becomes
# `autoRedeem5h` + `autoRedeemWeekly` + a new `autoRedeemFable`; omp migrates
# the legacy key into the two window keys on read, so no Kabmo code is coupled
# to either name. The RPC wire is byte-identical — 74 commands, 299
# definitions, 0 added/removed/changed — and `builtin-names.ts`, `MODEL_ROLES`
# and the slash registry are identical too (`/mcp smithery-*` was removed
# upstream but Kabmo never carried or forwarded those subcommands).
#
# One upstream change DOES reach a Kabmo surface, adopted here: a message that
# ends a `wait` no longer rides in the result. omp hands it to the recipient
# session, which injects it as its own `customType: "irc:incoming"` turn, and
# the wait answers `Wait interrupted by message.` with `interrupted: true` and
# no `details.waited`. Kabmo's wait card therefore loses the message block on
# new sessions (the old shape stays readable for sessions recorded before this
# pin), and the injected turn is drawn by `IrcNotice` from `details.from` /
# `details.message` instead of rendering the `<irc>` prompt envelope as a
# system notice.
#
# Not adopted, deliberately: `ask` notes (18.18.8) are typed into omp's own
# form dialog; the RPC host has no `formDialog` and walks the form field by
# field, so `details.notes` can never arrive here. The `/context` category
# split, `omp gc --strip` retention, the jq 1.8.2 shell, Hacker News/Sofya
# search engines, launch-service persistence and the browser/relay fixes are
# host-side or settings-neutral.
#
# 18.19.0 (2026-11-12): the schema's `source` line moves to 612 settings and the
# panel gains FOUR rows while losing ONE (net +3): `browser.webkit` and
# `browser.webkitPath` (tools / Grep & Browser) add omp's own headless WebKit
# engine, and `task.autoParallel` plus `task.steps` (tasks / Subagents) add
# judge-split top-level prompts and sequential subagent steps. `task.file` is
# removed with the `taskFile` argument it gated. No new `ui.condition` arrives,
# so `isConditionMet` needs no arm, and the six description-only updates
# (`ask.timeout`, `browser.cdpUrl`, `browser.enabled`, `browser.freezeOnTurnEnd`,
# `browser.headless`, `browser.tern`) reach the panel through the committed
# schema. The RPC wire keeps its 74 commands and 299 definitions — 0 added, 0
# removed, 5 changed — and `builtin-names.ts` gains only a `toolWireName`
# helper, while `MODEL_ROLES` and the slash registry (names, aliases and
# handlers) are unchanged.
#
# One upstream change DOES reach a Kabmo surface, adopted here: the `blocked`
# todo status is gone. omp deletes the `block`/`unblock` ops, the `blocker`
# note, the `[!]` marker and the `, N blocked` sentence, and reads a snapshot
# saved with blocked tasks back as `pending`. Kabmo's parser keeps the status
# because it reads tool text, and sessions recorded before this pin still carry
# it; new sessions simply cannot produce it.
#
# Not adopted, deliberately: `browser.webkit` / `browser.webkitPath` (engine
# choice for a tool Kabmo never calls), `task.autoParallel` (a judge-driven
# split of the model's own turns), `task.steps` (the card never drew a single
# spawn's instructions, and the default is off), the browser `app` keyword
# grammar and WebKit viewer, the `xd://read/sources` / `xd://read/urls` doc
# topics, `promptReference` on internal-URL schemes, the gh-run-watch step
# snapshots, and the OAuth-gated model modifiers — host-side or model-facing.
#
# 18.20.0 (2026-11-13): the schema's `source` line moves to 615 settings and the
# panel gains TWO rows (`encourageEdits` under model / Prompt, and
# `find.verifyModel` under tools / a new `Find` group), net +2; `find.hitThreshold`
# is registered with no `ui`, so omp's own panel has no row for it and the
# generator skips it the same way. One description changes
# (`model.toolCallLoopGuard.exemptTools` now also names `xd://` write devices).
# The RPC wire keeps its 74 commands and 299 definitions — 0 added, 0 removed,
# 1 changed: `SelectUiRequest` gains `initialIndex`, `selectionMarker`,
# `checkedIndices` and `markableCount`. `MODEL_ROLES`, the slash registry and
# the 30 `BUILTIN_TOOL_NAMES` are identical (`builtin-names.ts` gains a help
# table only).
#
# Not adopted, deliberately: the four `select` hint fields. They tell a host
# which row to focus and which rows are checked — the answer is still the one
# `{ value }` label (`parseValueDialogResponse` is unchanged), so Kabmo's
# dialog submits the same request and a valid label. They are supplied only by
# `ui.select` callers that want a marker (the TUI itself, and collab guests);
# Kabmo's own `ask` takes grouped form dialogs, so the fallback select path that
# would carry them is not the one it runs. Also not adopted: the read tool's
# list re-shaping (same `ReadToolDetails` fields and the same note text), grep's
# new `binaryMatches` detail plus its note and control-character sanitizing
# (the card draws `details.files` and the text), write's shebang executable bit
# moving before diagnostics, `touchesNoFiles` on `proc` device results, the
# `ssh-config` discovery provider and `ssh://` reads, LSP watched-file
# forwarding, the computer secure-input prompt and the `--allow-escape-sequences`
# fallback in gh-run-watch — host-side or additive fields Kabmo does not read.
#
# 18.20.2 (2026-11-14): the schema's `source` line moves to 622 settings and the
# panel gains FOUR rows, net +4: `auth.unpausedProviders` (providers / Services),
# `bash.allowedEnvVars` (shell / Bash), `commit.enabled` (tools / Available
# Tools) and `todo.midRunNudges` (tools / Todos). Three new settings are
# registered with no `ui` and therefore have no row, exactly as the generator
# treats every no-UI setting: `models.noJudge`, `models.noSpotlight` and
# `models.offline`. Two defaults change: `grep.contextBefore` 1 → 0 and
# `grep.contextAfter` 3 → 0, so a default grep shows only matching lines. The
# RPC wire is byte-identical — 74 commands, 299 definitions, 0 added, 0 removed,
# 0 changed — so the todo multi-target ops and the `session_clear` hook reach no
# Kabmo surface. `MODEL_ROLES`, the slash registry and the 30
# `BUILTIN_TOOL_NAMES` are identical.
#
# `auth.unpausedProviders` is the first new row to carry a `ui.condition`
# (`unpausedProvidersNotProject`). `isConditionMet` has no arm for it and its
# default shows the row, which is the right answer: the panel edits the global
# layer, and `omp config list --json` carries no provenance, so Kabmo cannot
# tell a project layer's disregarded list from an unset one.
#
# Not adopted, deliberately: `/commit` and the eval `commit` namespace (a
# host-side workflow; Kabmo's own commit path is unchanged), the `session_clear`
# extension event (not on the RPC wire), the `antigravity-cli` ACP provider
# (host-side), the `--no-judge` / `--no-spotlight` / `--offline` CLI flags
# (their `models.*` settings carry no `ui`, so the panel has no row for them),
# path-scoped bash allow rules and
# per-rule `env` (host-side approval), TTSR `repeatMode` (per-rule config, no
# panel row), composer paste formatting, `/fork` aborting an active response,
# and the model-discovery retry — host-side or model-facing.
#
# 18.20.3 (2026-11-16): the schema's `source` line moves to 625 settings and the
# panel gains THREE rows, net +3, all under memory / Mnemopi and all gated by
# the `mnemopiActive` condition `isConditionMet` already answers:
# `mnemopi.recallRelevance` (enum auto/on/off, default off),
# `mnemopi.embeddingQueryPrefix` and `mnemopi.embeddingInputType` (boolean,
# default off). The RPC wire is byte-identical — 74 commands, 299 definitions, 0
# added, 0 removed, 0 changed — and `MODEL_ROLES`, the 30
# `BUILTIN_TOOL_NAMES` and `settings-ui.ts` are identical too.
#
# Two upstream changes reach Kabmo's data, neither needing code:
#   - the bundled `seance` consult agent is removed with its slash command, task
#     policy, prompts and the `seanceSource` artifact plumbing. Kabmo never
#     named it.
#   - a stepped `task` spawn now delivers each earlier stage's result to the
#     spawning agent as an IRC message carrying `progress: true`. Kabmo keeps
#     that field and its notice card already draws the badge.
#
# Not adopted, deliberately: the browser's pointer-space/screenshot limits and
# `tab.route`/`requests`/`waitForUrl` grammar (Kabmo never drives that tool),
# the abort signal on an approval prompt (the RPC host passes none, so the
# dialog Kabmo shows cannot be cancelled from here), the session-delete
# ordering, `/commit`'s BOM/C-quoted paths, the find tool's `lexicalFallback`,
# clipboard stderr capture, Perplexity's sign-out wall, IDA 9.5 SDK calls and
# `xd://` device URLs refusing a line selector — host-side or additive fields
# Kabmo does not read.
#
# 18.21.0 (2026-11-17): the schema's `source` line moves to 627 settings and the
# panel gains ONE row, `tui.renderEmbeds` (appearance / Display), net +1;
# `task.agentPrewalkAuto` is registered with no `ui`, so omp's own panel has no
# row for it and the generator skips it the same way. The local TTS backend
# moves from Kokoro-82M to Phonon 31M: `tts.localVoice` and `speech.voice` swap
# their twelve voice ids (default `af_heart` → `harper`), and `tts.localSpeed` /
# `speech.speed` narrow their ladder from 0.5–2.5 to 0.8–1.3. omp migrates a
# stored Kokoro voice and a `local/kokoro` speech role on read, so no Kabmo code
# is coupled to either name. The RPC wire keeps its 74 commands and gains ONE
# ADDITIVE definition (299 → 300), `ShellForkOutcome`, carried by the new
# `BashResult.fork`; one description changes (`hasPendingAsyncWork` now also
# names child agents and queued peer messages). `MODEL_ROLES`, the 30
# `BUILTIN_TOOL_NAMES` and the slash registry are identical.
#
# The run lifecycle is reworked internally: a run opens at its first
# `agent_start` and closes at exactly one `agent_end`, and every model loop that
# stops while the run goes on emits `agent_pause` instead. The RPC, JSON print
# and collab wires keep their per-loop `agent_end` shape (`loop-end-wire.ts`):
# a pause is `agent_end {isTerminal:false, yielded, awaitingAsyncWork?}`, which
# is exactly what Kabmo already folds, so no frame handling changes. Two
# consequences DO reach Kabmo's state machine, both already correct:
#   - `prompt_result` now reports at a yielded pause, not only at the run's end.
#     Kabmo's fold only acts on `agentInvoked:false` (a prompt that opened no
#     turn), so a real run's frame still changes nothing.
#   - `get_state.isSettled` no longer reads `hasPendingAsyncWork` directly; the
#     run stays open while a job, child agent or peer message can wake it, so
#     the verdict is unchanged. `session_settled` therefore still implies no
#     wake source.
#
# Two upstream changes reach a Kabmo surface, neither needing code:
#   - a `bash` call that overlapped another on the session's shell now reports
#     `details.fork {carried, jobs}` and appends a notice naming what was lost
#     (state, or background jobs left in the copy). Kabmo renders the result
#     text, so the notice shows as-is; the field is additive.
#   - a bash redirect into a handler-written URL (`> proc://<id>/kill`,
#     `> xd://<tool>`) now performs the write and reports the handler's answer
#     as a result notice. Kabmo's extension writes `xd://propose` through the
#     `write` tool, whose path is unchanged.
#
# Not adopted, deliberately: `tui.renderEmbeds` (it only reaches the system
# prompt when `tuiTranscript` is on, which is the interactive TUI; RPC, print,
# ACP and subagents pass false, so Kabmo's agent is never invited to emit
# `<img>`/`<iframe>`), `task.agentPrewalkAuto` (a per-agent prewalk policy with
# no panel row), the `ask` tool's image answers (`formDialog` only; the RPC host
# walks the form field by field and never carries images), the `Model.reasoning`
# field becoming optional (Kabmo already treats `undefined` as "not reported"),
# and the TTS/Phonon, browser scratch-page, MCP reconnect, `/move` rescope,
# pinned-Hub download and selective-commit index-retry work — host-side or
# model-facing.
#
# 18.22.0 (2026-11-17): the schema's `source` line moves to 629 settings and the
# panel gains FIVE rows while losing THREE (net +2). The `ida` TOOL is gone from
# `BUILTIN_TOOL_NAMES` (30 → 29 tools) and binary analysis moved behind `read`
# selectors and eval's `dsm` namespace, so the `ida.enabled` row is deleted
# while `ida.python`/`ida.installDir` stay. In its place:
# `disassembler.backend` (auto/ghidra/ida/none), `disassembler.maxOpen` and
# `disassembler.idleCloseSec` (tools / Disassembler), plus `ghidra.installDir`
# and `ghidra.python` (tools / Ghidra). `worktree.onExit` gains `force`, which
# removes every worktree without asking, uncommitted work included. The RPC wire
# is byte-identical — 74 commands, 300 definitions, 0 added, 0 removed, 0
# changed — and `MODEL_ROLES`, the slash registry and `modes/settings.ts` are
# identical, so nothing Kabmo folds or guards moved.
#
# One upstream change reaches Kabmo's read surface, and needs no code: reading
# an executable (ELF/PE/Mach-O, extensionless included) now answers on-disk
# metadata only and never starts a backend or a download; the analysis views
# (`:overview`, `:imports`, …) are an explicit opt-in, and IDA databases require
# `disassembler.backend=ida`. Kabmo renders the result text as-is.
#
# Not adopted, deliberately: the `dsm` eval namespace and its `xd://eval/dsm`
# doc topic (advertised only when a backend resolves, which needs IDA or a
# Ghidra provisioning pass; Kabmo never scripts it), the Ghidra/PyGhidra
# runtime and its managed venv, `read`'s universal-Mach-O metadata slices, the
# plan review's save-stays-open change (TUI overlay; Kabmo's review is its own
# `xd://propose` flow), the `worktree.onExit=force` execution path (Kabmo offers
# the setting from the schema but does not act on it), and the session-view
# copy elision, ctime-based selective-commit windows, deleted-file call
# matching, LSP `PathMap`, mlx venv and CLI worker-selector renames — host-side.
# 18.22.2 (2026-11-18): the schema's `source` line moves to 632 settings and the
# panel gains THREE rows, net +3, all under providers / Services:
# `live.endpoint` and `live.apiKey` (the key is a credential, so the panel masks
# it) and `providers.webKeyless` (boolean, default true). `live.voice` stops
# being an enum and becomes a free-form string that still ships the same nine
# voices as `ui.options`; omp's own panel renders string+options as a submenu and
# so does `RowEditor`, so the row is unchanged on screen and a custom voice name
# is config-only in both. The RPC wire is byte-identical — 74 commands, 300
# definitions, 0 added, 0 removed, 0 changed — and `MODEL_ROLES`,
# `tools/builtin-names.ts` (29 tools) and the slash registry are identical too.
#
# The generator carried no `credential` marker at all: it read
# `definition.isCredential`, a getter on the `Setting` instance, while
# `orderedSettings()` hands it the raw `SettingDefinition`, where the marker is
# `credential`. Every credential row therefore rendered in plain text. Fixed in
# `scripts/omp-schema.mjs`; four rows now mask (`live.apiKey`,
# `mnemopi.embeddingApiKey`, `mnemopi.llmApiKey`, `hindsight.apiToken`).
#
# Two upstream changes reach Kabmo's surfaces, neither needing code:
#   - RPC `login` no longer refuses a provider with an at-your-own-risk warning
#     (`antigravity-cli`, `google-antigravity`): the warning arrives as an
#     `extension_ui_request` `input` (placeholder `yes`) and the flow continues
#     on "yes". Kabmo's login dialog already renders a non-secret `input` as a
#     text field and posts the value, so those logins can now be completed.
#   - an over-quota 429 now always ends with a terminal `agent_end`, which is
#     the frame Kabmo's fold already treats as the run's close.
#
# Kiro arrives as a built-in provider (`/login kiro`, credits in `/usage`). It
# reaches the console through `get_login_providers` with no list to edit, and
# the provider icon falls back to its initials badge.
#
# Not adopted, deliberately: the browser's native-window report, `select()`
# label/value/index choices, the subagent browser context and the relay/Tern
# `app` gating (Kabmo never drives that tool), the computer tool's `setValue`
# numbers and macOS takeover messages, the eval `commit` argument validation and
# hook output, `/restart` re-execing through the launcher, the background
# prompt-history write, shared discovered-model builds, Anthropic's demoted
# reasoning replay and `omitDemotedReasoning`, the subagent `yield` changes
# (model-facing), `^model` punctuation, `/copy` reading `out://` replies, the
# goal-mode tool roster fix, selective-commit submodule/sparse handling, the
# Zhipu quota-reset retry, status-line credential selection, the `--continue`
# breadcrumb rule and the LSP inotify pruning — host-side or model-facing.
#
# 19.0.0 (2026-11-19) is a BREAKING release upstream. The schema's `source` line
# moves to 638 settings and the panel gains SIX rows: `providers.
# cacheWarmingStrategy` (auto/keepalive/compact), `providers.
# cacheWarmingCompactPercent` and `providers.cacheWarmingCompactTokens`
# (providers / Protocol), `task.crossInstance` (tasks / Subagents),
# `mcp.evalNamespaces` and `mcp.builtinTransforms` (tools / Discovery & MCP).
# `composer.predictions` flips its default false → true (Kabmo has no prediction
# surface, so the row is editable and nothing reads it), `task.enableLsp` is
# relabelled "LSP Edit Checks in Subagents" and now gates only formatting and
# diagnostics, and four descriptions change. The RPC wire keeps its 74 commands
# and gains ONE ADDITIVE definition (300 → 301), `CacheWarmingMethod`, carried
# by a now-required `method` on `cache_warming_start`/`_end`; one description
# changes (`ManualCompactionStartEvent`). `MODEL_ROLES`,
# `tools/builtin-names.ts` (29 tools) and the slash registry are identical.
#
# Three upstream breaks DO reach a Kabmo surface, each fixed with the bump:
#   - `artifact://<id>` became `local://<id>.log`, and the spill file moved from
#     `<sessionDir>/<id>.<kind>.log` to `<sessionDir>/<id>.log`. The `details`
#     record is unchanged, so the chip still finds the id; `readArtifact` now
#     probes `<id>.log` first and falls back to the legacy name for a session
#     recorded before the pin (`artifacts.server.ts`).
#   - `proc://` reports a daemon `UnitSnapshot` — `{key, label, pids,
#     policy.hold}` — instead of the broker's `{name, pid, persist, detached}`.
#     Kabmo's `ProcDaemon` reader maps both generations, so the service name,
#     pid and mode facts survive (`shared/lib/omp/session/proc-daemon.ts`).
#   - the `wait` ladder is two rungs, 5 s then 4 minutes, and the timeout
#     sentence now continues with "Nothing else left? …". The window still ends
#     the first sentence, so the parser is unchanged; the constant and its
#     comments moved (`wait-idle.ts`).
#
# `/handoff` is now a background compaction (`session.compact(focus, {mode:
# "handoff"})`), and the RPC `handoff` command no longer refuses while a
# response is in flight. Kabmo never calls the RPC verb; `/handoff` and
# `/compact handoff` are forwarded as prompts, and `manual_compaction_start`
# arriving mid-stream is already folded. `handoff` stays in
# `CONVERSATION_MOVING_COMMANDS` because the compaction still rewrites the
# transcript a side question snapshotted.
#
# Not adopted, deliberately: the unified per-user daemon and `omp ps --json`'s
# `{daemon, reports}` shape (Kabmo never runs `omp ps`), built-in MCP transforms
# and eval namespaces, cross-instance task discovery, Tern live cards, the `btw`
# draft mode, the `bash` `notify` option and `excludeFromContext` on bash/eval
# messages, the `read` binary-resource backing file, grep's notebook projection
# and gitignored hint, the `todo` active-phase selection, the `yield`
# schema/result changes, `/restart` re-execing through the launcher, the
# `--continue` breadcrumb rule, the commit/hook fixes, the browser/computer
# fixes and the LSP inotify pruning — host-side or model-facing.
# 19.0.1 (2026-11-20) is a PATCH release: no breaking change, no RPC wire
# change (`rpc-wire.schema.json` is byte-identical — 74 commands, 301
# definitions), no settings change (every `*-settings` domain is byte-identical,
# so the panel stays at 638 settings / 477 entries and `omp:schema:check` passes
# on the regenerated file). 27 files under `pi-coding-agent/src` differ (26
# changed, 1 added `utils/stream-newlines.ts`).
#
# ONE upstream break reaches a Kabmo surface, and it is the lease probe:
#
#   On Linux the session ownership lease is now an open-file-description lock on
#   `<session-owners>/<id>.lock` instead of an abstract socket, so the file Kabmo
#   probes finally exists there — but the primitive is NOT `flock`. Linux keeps
#   `flock(2)` and record locks in separate spaces, so a `flock` probe acquires a
#   lease another omp holds and reports "free" (measured in a Linux container,
#   bun 1.4.4: `flock` said free, `F_OFD_GETLK` said `F_WRLCK`). Kabmo would
#   then spawn a second writer on a session another instance owns, and omp forks
#   the session. `lease-flock.server.ts` became `lease-probe.server.ts`: `flock`
#   on macOS, `F_OFD_GETLK` on Linux, and `holdLeaseForTest` takes the same
#   primitive per platform so the test's holder is one omp recognises.
#
# Two more fixes reach a Kabmo surface and need no code:
#   - A PTY transcript no longer gains a blank line when a `\r\n` ending is
#     split across two terminal reads (`bash-executor.ts` now runs the chunk
#     through `StreamNewlineNormalizer` instead of a per-chunk `replace`).
#     Kabmo renders the `bash` tool text verbatim; the minimize `details` are
#     unchanged.
#   - `--resume <id>` under `--mode rpc` no longer fails at start when the
#     session's recorded directory is gone; it opens in place. Kabmo passes
#     `--resume <file>` for a reattached session (`rpc/constants.ts`), a path
#     `SessionManager.open` takes directly, so that prompt never ran here.
#
# One additive `models.yml` field, no code: `snapcompactShape` (`{variant,
# frameSize}`) on a model, on `modelOverrides.<id>` and on an extension
# `registerProvider` model. Kabmo's only `models.yml` writer sets `maxTokens`
# and `thinking` through `setIn`, so a value omp wrote survives the round trip,
# and `models-validation.ts` ignores unknown model keys (omp's schema does too).
#
# Also fixed upstream, host-side or TUI: `^model` mentions in queued messages
# (`steer`/`follow_up`, ACP steering) expand instead of reaching the model as
# literal text, and the "m<N> now available" notice is no longer repeated;
# `/loop` and `/goal` wait for a yielding run's background jobs; a gateway's
# advertised modalities and output cap are read (and a `transport: pi-native`
# provider skips the provider's own model discovery); the first turn after a
# compaction loses its spurious cache-miss marker; plan review measures "approve
# and keep context" against the selected tier; `/session` reports the `local://`
# directory and `/copy local` copies it; the browser relay survives a browser
# without the `downloads` permission; a plugin manifest with a non-string
# `extensions` entry loads instead of throwing; the Windows shell `dirname`
# builtin and Windows bash minimizing are fixed; native dock order and the
# `omp://tools` docs moved.
#
# 19.1.0 (2026-11-21) is a BREAKING release upstream: `xd://` tool DEVICES are
# gone, replaced by tool COMMANDS. Rarely-used tools are unmounted from the
# request and installed as bare commands of the embedded shell, so the model
# runs `resolve "<reason>"`, `propose <slug>` or `lsp --help` through `bash`;
# each invocation is recorded on `details.toolCommands[]` as
# `{tool, mode, exitCode, args?, inner?}`, with the wrapped tool's own result in
# `inner`. Doc topics moved from `xd://<tool>/<topic>` to
# `help://<tool>/<topic>`, and `tools.xdev`/`xdevDocs`/`xdevInlineDevices`/
# `xdevNotices` were renamed to `tools.commands`/`commandDocs`/`commandInline`/
# `commandNotices`. The RPC wire goes 74 → 77 commands and 301 → 308
# definitions (additive: `abort_and_deliver_queue`, `resume`,
# `get_model_picker`, `DataUiResponse`, `FormUiRequest`, `ModelPicker*`), and
# the settings panel 638 → 643 rows / 477 → 482 entries.
#
# THREE upstream breaks reach a Kabmo surface, each fixed with the bump:
#
#   - THE ASK FORM. `RpcExtensionUIContext` now has a real `formDialog`, so the
#     `ask` tool stops walking its HTML form one blocking dialog per control and
#     sends the WHOLE form as one `extension_ui_request` with `method:"form"`
#     (`{html, timeout?}`, no `title`), answered by ONE `extension_ui_response`
#     carrying `{data}`. Neither half of Kabmo's bridge listed the method: the
#     server forgot the request a reattaching client must answer and the client
#     never queued it, so the agent parked forever with nothing on screen.
#     `form` is now in `ANSWERABLE_UI_METHODS`; `splitAskFrames` claims the
#     frame by its `html` (the exact string the tool call carries) and hands it
#     to `FormDialog`, which builds the reply with `buildFormData` — mirroring
#     omp's own validation (unknown keys, disabled options, array-vs-string
#     choices and `required` fields are all refused with the field named).
#   - THE STAGED PROPOSAL. `resolve`/`reject`/`propose` are tool commands now,
#     so the decision arrives as a `bash` call whose result carries
#     `details.toolCommands[]`. `Resolve`/`AstEdit`/`Lsp`/`Mcp` read the wrapped
#     tool's `inner` details and parsed `args` through
#     `shared/lib/chat/tool/tool-commands.ts`, and the panel registry treats a
#     SOLE invocation (`resolve "x"`, nothing piped or redirected) as that
#     tool's own call — otherwise a terminal console drew over the decision.
#     The preview reminder also changed wording ("run `resolve`" instead of
#     "write to `xd://resolve`"), which `SystemNotice` now recognises.
#   - THE TOOL DOCS. `read xd://<tool>/<topic>` became
#     `read help://<tool>/<topic>`; the doc-read path accepts both, because a
#     session recorded before the pin still carries the old URL.
#
# Also adopted with no code: `set_thinking_level` accepts `auto` (Kabmo already
# sends the ladder's own values and skips `auto` in a queue replay),
# `set_model` takes an optional `thinkingLevel`/`role` (Kabmo passes neither),
# and the first JOB wait in a top-level session skips the 5 s floor — the
# window is still parsed from omp's sentence, never from the rung.
#
# Not adopted, deliberately: `abort_and_deliver_queue`, `resume` and
# `get_model_picker` (Kabmo's Stop is `abort` and its picker is its own
# catalog), the daemon-shared MCP host and its `mcp.shared`/`mcp.idleStopMinutes`
# rows, the `magic` edit mode and `edit.magic.model`, Binary Ninja and
# `binja.*`, the archive full-text index, extension provider overrides, the
# `ask` form's option NOTES and images, MCP 2026-07-28, the native
# browser-relay host (Kabmo runs no `omp browser-relay`), collab session
# controls, `pty.notify`, the job-stream files in `proc://<id>/streams`, and the
# transcript-search, selective-commit, Spotlight, TTSR, retry and browser
# fixes — host-side or model-facing.
# 19.1.1 (2026-11-23) is a PATCH release by wire and by panel: the RPC schema is
# BYTE-IDENTICAL to 19.1.0 (77 commands, 308 definitions, same sha256) and
# `builtin-names.ts`, `model-roles.ts`, the 89-spec slash registry and pi-tui's
# `settings-defs.ts` did not move. The settings registry goes 643 → 644 and the
# panel 482 → 483 entries, one net row: `computer.takeover` REPLACES
# `computer.backgroundFallback` (four values, default `fallback`; omp carries a
# stored `refuse` over and drops the rest, since the old `takeover` is the new
# default), and `todo.backend` (string, default `native`, `options: "runtime"`)
# names the extension that mirrors the todo list. Kabmo's panel reads both from
# the regenerated schema and no code named the old key.
#
# Nothing else reaches a Kabmo surface, measured rather than assumed:
#   - the `ask` split-radio refusal (one `name` per radio in one fieldset) sits
#     BEFORE the host branch, so it applies to Kabmo's `method:"form"` host too —
#     but it answers a plain tool result with no answers, which the ask card
#     already renders through `FallbackOutput`, and Kabmo never authors a form.
#   - background job labels are collapsed and bounded in one helper
#     (`formatAsyncJobLabel`): same 120-character cap, newlines folded first.
#     Kabmo draws the label verbatim, so a multi-line command reads as one line.
#   - `model_change` records the routed model identity (`provider/model@upstream`)
#     when a model is pinned to an openrouter/vercel-gateway route; every Kabmo
#     consumer forwards `${provider}/${modelId}` back to omp, which resolves the
#     exact selector, and `omp models --json` lists no routed rows, so the
#     composer's catalog match behaves as before.
#
# Not adopted, deliberately: `/wt`'s post-checkout hook, the `tree` status
# segment, `pi.registerTodoBackend()` and the `phasesChanged` mirror, the
# gateway's discovered models for `pi-native` providers, the `column` shell
# builtin, RPC-host MCP cleanup, the restored-job and exit-diagnostics fixes,
# and the selective-commit, Spotlight, TTSR, browser, scraper and Magic Edit
# work — host-side, TUI or model-facing.
#
# 19.2.0 (2026-11-25): the schema's `source` line moves to 647 settings and the
# panel gains THREE rows, net +3, all under interaction / Input and all gated by
# the `vimModeEnabled` condition `isConditionMet` already answers:
# `tui.vimShowCommand` (boolean, default true), `tui.vimYankToClipboard`
# (boolean, default false) and `tui.vimStartMode` (enum insert/normal, default
# insert). Two defaults flip, and the panel shows the schema's value:
# `eval.tools.enabled` true → false (kernel-defined tools are opt-in) and
# `task.crossInstance` false → true (cross-instance agent messaging is on unless
# disabled). `prewalk.auto` gains `escalate` and `prewalk.from` /
# `prewalk.autoTarget` document it. The rest is description wording that now
# names keys as glyphs (`Esc` → `⎋`, `Tab` → `⇥`, `Ctrl+C` → `⌃C`) plus the
# large-paste "chip" sentence; no `ui.condition` is new. The RPC wire keeps its
# 77 commands and 308 definitions and gains TWO ADDITIVE leaves on `BashResult`:
# `movedCwd` (the command ended in a different directory) and `errexit`
# (`set -e` left on), both already spoken by the result's `Reset before the next
# call: …` notice. `MODEL_ROLES`, the 30 `BUILTIN_TOOL_NAMES` and the 89-spec
# slash registry (including its TUI-only name set) are identical.
#
# The schema GENERATOR had to move with the release: pi-tui no longer ships a
# settings surface, so its `src/overlays/settings-defs.ts` answers ENOENT. The
# tab order now lives in `pi-coding-agent/src/config/settings-defs.ts` and each
# label in `ui/overlays/settings/pages.ts`; `scripts/omp-schema.mjs` imports
# both. A pin bumped without that change fails the schema gate instead of
# generating.
#
# ONE upstream break reaches a Kabmo surface, adopted here: the `ask` FORM no
# longer enforces field rules. `parseFormDialogResponse` (`modes/rpc/rpc-mode.ts`)
# dropped its `fieldError` pass, so `required`, `pattern`, `min`/`max`,
# `minlength`/`maxlength`, `email` and `url` are not refused — the rebuilt TUI
# dialog flags a broken answer as you type and still sends it, so the model can
# reply instead of the user satisfying the control. Kabmo's card disabled Submit
# until every `required` control was filled, which would park a form omp now
# accepts. `shared/lib/chat/ask-form/data.ts` no longer carries `missing`; an
# unanswered control is absent from `{ data }`, and only the structural rules
# remain (unknown key, disabled option, array-vs-string, at least one entry).
# The mounted `FormDialog` test asserts the new gate.
#
# Also adopted with no code: an interrupt carrying queued input now backgrounds
# a running bash/eval (`detachTools`) instead of killing it, and the result
# text states what the next call starts without; Kabmo renders both as text.
#
# Not adopted, deliberately: the extension/hook/custom-tool UI migration to the
# host's pi-tui (Kabmo's extension only calls `ctx.ui.notify`), the `--no-tools`
# restriction, the rebuilt TUI's Vim mode and its three rows (panel-only),
# OpenRouter-backed model discovery, the archive evaluation APIs, the
# daemon-coordinated `providers.maxInFlightRequests`, config stat-polling,
# `--continue`'s "newest unopened session" rule (Kabmo passes `--resume <file>`),
# the rewind-to-new-session change (Kabmo forwards no `/rewind`) and the
# `fileToUri`/`uriToFile`/`EquivalentUriMap` removal from `lsp/utils` (nothing
# here imports it) — host-side, TUI or model-facing.
#
# 19.2.1 (2026-11-28): the schema's `source` line moves to 648 settings and the
# panel gains ONE row, `bash.reapBackground` (shell / Bash, boolean default
# true), net +1. Its description says the reminder and the session-end reaping
# are OFF in RPC mode, which is the mode Kabmo speaks, so the row is offered but
# nothing here reads it. The RPC wire keeps its 77 commands and 308 definitions
# byte-for-byte: the only schema changes are three descriptions, the queue
# chip's (`QueueChip.text` / `QueueState.liveSteered`), which now state that
# input the agent already took leads the list until the transcript records it.
# `BUILTIN_TOOL_NAMES` (29), `MODEL_ROLES`, the 89-spec slash registry and the
# 47 TUI-only names are identical.
#
# One new shell command DOES reach a Kabmo surface and needs no code: `o2ctl
# services add|ls|stop` is a bash TOOL COMMAND when services can launch. It runs
# through omp's own handler rather than the tool-command recorder, so it never
# appears in `details.toolCommands[]`; its text still renders in the Bash card,
# and no panel key names it.
#
# Also adopted with no code: a command run inside a session now sees
# `PI_SESSION_ID` / the session-file path (host-side env), and an assistant
# reply's SVG fences and HTML embeds render inline again on graphics terminals
# (TUI only — Kabmo has its own markdown renderer).
#
# Not adopted, deliberately: `o2ctl` itself (Kabmo's own service controls own
# `proc://`), background-process detection and reaping (off under RPC),
# `archive.transcript` and the budgeted `history://` view (eval and TUI
# surfaces), the `agent://<id>/model` and `/effort` controls (Kabmo's own
# composer), Tern/TSP image annotation and collab links, the fast-tier account
# selection, `agents`/`ovnfs` session stamps, `bash.reapBackground` as a
# behaviour (row only), the rules-overlay rebuild fix, the idle-follow-up fix,
# the goal budget resume, LSP import ordering, checkout containment for
# `..`-prefixed directory names, Copilot 1M ACP resume, model-catalog modifiers
# and the shell/PTY descendant cleanup — host-side, TUI or model-facing.
#
# 19.3.0 (2026-11-28) is a BREAKING release upstream. The schema's `source` line
# moves to 659 settings and the panel to 499 entries: 18 rows added, 6 removed,
# net +12. `display.toolActivity` (enum detailed/concise/hidden, default
# detailed) REPLACES `display.hideToolActivity`; the fullscreen terminal adds
# `tui.screen` (inline/fullscreen) plus `tui.copyOnSelect`, `tui.exitTranscript`,
# `tui.fullscreenMouse`, `tui.scrollbar`, `tui.wheelLines` and
# `tui.showLinkUrl`; `wait.idleTimeout` (string, default ladder),
# `find.timeoutMs` (20000), `compaction.handoffTimeoutSeconds` (0) and
# `images.questionRouting` (auto/active) land under tools/context;
# `gitlab.enabled` (false) gates the new tool; `codexResets.expirySalvage`,
# `speech.cloud`, `startup.modelScopeNotice`, `tier.devin` and
# `git.childRepoDiscovery` complete the list. Removed outright:
# `commands.enableClaudeUser`, `commands.enableOpencodeUser`,
# `providers.antigravityEndpoint` and `tools.speculativeExecution.enabled` /
# `.maxInFlight` — no Kabmo module named any of them, and the old rows would be
# writes omp rejects. Defaults that moved: `async.printWake` false → true,
# `tools.commandNotices` true → false, `tui.titleSpinner` braille → centered
# (the value is new), `model.toolCallLoopGuard.exemptTools` gains `vibe_wait`.
# `providers.fetch` drops `native`/`trafilatura`/`lynx` for `local` (auto,
# local, parallel, firecrawl, jina), and `snapcompact.shape` renames
# `silver16-bw` to `cjk16-bw` — both are panel enums, so a stale schema would
# offer a value omp no longer accepts.
#
# The RPC wire goes 77 → 78 commands and 308 → 312 definitions: ADDITIVE only.
# `clear_context` (no params) answers `{ droppedCount }` and fails with
# `session_busy` while a response streams or a foreground bash/eval runs; the
# new definitions are `ClearContextResult`, `LogoutAccountConnection`,
# `LogoutAccountLink` and `SessionAiu`, and five leaves are added to existing
# results: `LogoutAccount.connection`, `LogoutResult.signOutError`,
# `SessionStats.aiu`, `Usage.aiu` and `Usage.aiuMissing`. `notification`,
# `sessionEvent`, `serverFrame` and `inbound` are byte-identical, and `logout`'s
# params still take exactly `providerId`/`credentialId` (the SDK's `disconnect`
# was never on the wire). `BUILTIN_TOOL_NAMES` goes 29 → 30 with `gitlab`,
# opt-in through `gitlab.enabled: false`; `MODEL_ROLES` is identical. The slash
# registry is 90 specs with the SAME TUI-only set as 19.2.1 (41 specs, 46 names
# with aliases), so the guard's rows do not move — but auditing it against that
# set found `local` (a `handleTui`-only `local://` editor opener) missing from
# the guard, which is fixed here. Text mode gains `/ultrafast` and `/fast`,
# `/ultrafast`, `/computer` now toggle with no argument — omp executes all
# three itself under RPC, so a forward keeps working.
#
# Three earlier breaks were checked against Kabmo and need no code:
#   - `bash` and eval `sh` no longer accept `cwd`. Kabmo's only bash RPC call
#     sends `{ type: 'bash', command }` (`session-commands.ts`), and a model's
#     tool args are omp's own schema.
#   - `logout` revokes at the provider and reports `signOutError`; the
#     credential is removed regardless. `provider-logout.ts` sends
#     `{ type: 'logout', providerId, credentialId }` and already reports
#     `remainingSource`, so the removal it promises is still what happens.
#   - `bash` output notices are now bracketed and shorter (`[took 1.23s]`,
#     `[exit code 3]`, `[next call: cwd → …, set -e off]`). Kabmo reads the
#     result's `details` (`wallTimeMs`, `exitCode`, `async`, …), never that
#     prose; the wait sentences it DOES parse (`No job finished within …`,
#     `Nothing new after … of back-to-back waits`) are unchanged.
#
# Adopted with code: the regenerated schema; a `gitlab` phrase in
# `tool-phrases.ts` (the tool draws through the generic panel, disabled by
# default); and the provider census — `kimi-code-global`, `arkanecloud` and
# `refuseless` join `VENDOR_PROVIDER_IDS` while the retired
# `google-antigravity` / `google-gemini-cli` leave it, and Kimi's global
# deployment joins its glyph and display name.
#
# Not adopted, deliberately: `clear_context` (omp's `/clear` stays TUI-only and
# Kabmo's guard still refuses it; Kabmo has no clear-in-place action), the new
# `signOutError` field, `auth.encrypt` (opt-in sealing of omp's own `agent.db`
# credential store; Kabmo reads `get_login_providers`, not that file), the
# fullscreen/Vim/snapcompact/voice surfaces, `/tan`'s fork semantics, the
# colored mention palette, print mode's background wake, handoff timeouts, and
# the removal of other agents' config discovery (Kabmo reads those files
# itself) — host-side, TUI or model-facing.
#
# 19.4.1 (2026-12-01): the schema's `source` line moves to 666 settings and the
# panel to 504 entries. Two rows are added, both plain booleans:
# `ssh.multiplexing` (tools / Execution, default true) and
# `toolInterceptor.enabled` (interaction / Approvals, default false). The other
# two additions carry no `ui` block and therefore reach neither omp's panel nor
# this schema: `toolInterceptor.rules` (the regex/judge rule list) and
# `hindsight.mentalModelMaxTokens`. Descriptions change on four rows
# (`startup.showSplash`, `statusLine.separator`, `tui.motion` including both of
# its options, `tui.titleState`); no row is removed or renamed.
#
# The RPC wire keeps its 78 commands and 312 definitions, with ONE additive
# leaf: `noop` on `ToolResultMessage` and `HostToolResultPayload`, which omp
# sets on a `vibe_wait` that found nothing to wait for so its tool-call loop
# guard still counts the call. `BUILTIN_TOOL_NAMES` (30) and `MODEL_ROLES` are
# byte-identical; the slash registry's command and TUI-only name sets did not
# move, so `tui-only.ts` needs no row.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - An RPC `prompt` that arrives while only agent-started work streams now
#     parks until that work drains instead of failing busy. A prompt sent while
#     another CLIENT turn is in flight still answers `session_busy`, and
#     Kabmo's own dispatch gate refuses at its `busy` flag before either case.
#   - `login` runs `refreshAfterLogin`: it re-discovers the provider online and
#     adopts a default model inside the login process. Kabmo runs that command
#     in a throwaway `--no-session` child and reloads the provider list after
#     the response, so the new credential and its models are observed and no
#     session state is assumed.
#   - A `bash` result gains `details.access` (`read`/`write`/`execute`) and
#     `details.changes` (write/edit dispatches for files its builtins changed);
#     an eval tool-command dispatch gains `archive`. All additive, and Kabmo's
#     readers narrow the fields they name.
#   - `toolInterceptor` blocks a matching call before approval and answers with
#     the rule's guidance as the tool result. Kabmo renders whatever result or
#     dialog arrives; the two settings are served from the schema.
#   - MCP elicitation during a tool call or a `read` arrives through the
#     existing `form` method, which Kabmo has answered since 19.1.0.
#
# Not adopted, deliberately: TUI-only work (the aborted-reply marker, the
# `/move` and `/wt` interrupt-and-announce flow, subagent-view command
# dispatch, status-line presets, fullscreen editing, ask-form `<mark>`
# styling), the cross-instance wake budget and prompt-cache changes
# (model-facing), the 64 MiB / UTF-8 RPC stdin limits (unreachable frame
# sizes), and the `tools.maxTimeout` clamp on an explicit `timeout: 0`
# (model-facing; Kabmo forwards no timeout).
#
# 19.4.2 (2026-12-03): the schema's `source` line moves to 669 settings and the
# panel to 507 entries — 669 is also what `omp config list --json` answers, so
# this release adds no config-only key. `images.autoResize` (boolean, true) is
# RENAMED to `images.noAutoResize` (boolean, false) with an inverted meaning,
# and `secrets.enabled` turns from boolean/false into an enum (auto | on | off,
# default auto). Three rows are added: `input.confirmExit` (interaction/Input,
# off | double | confirm), `prewalk.escalateTimeoutMs` (model/Prewalk, 1000) and
# `providers.openaiExternalWebAccess` (providers/Services, true). One
# description changes (`model.toolCallLoopGuard.toolCallReminder`).
#
# The RPC wire keeps its 78 commands and 312 definitions. Additive only: a
# `richText` leaf on `RestoredQueuedMessage` and `sessionId` on
# `NewSessionParams`/`OpenSessionParams`/`SwitchSessionParams`, whose `required`
# list is relaxed accordingly. `BUILTIN_TOOL_NAMES` (30) and `MODEL_ROLES` are
# byte-identical. The `/login` roster keeps the same 102 provider ids (only its
# order and new `login-group` presentation change), so `VENDOR_PROVIDER_IDS`
# does not move. The slash registry goes 91 → 93 specs: `sampling` carries a
# text-mode `handle`, so Kabmo forwards it, while `secrets` is `handleTui`-only
# and is added to the guard in `tui-only.ts`.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - RPC `switch_session` now resolves `sessionId` instead of `sessionPath`.
#     Kabmo never sends that command; a session is reattached by spawning
#     `omp --resume <file>`, and `--resume` still accepts a path, an id prefix
#     or a picker.
#   - `new_session`/`open_session` accept an optional caller-supplied
#     `sessionId`; Kabmo mints ids by spawning and reading the reported id.
#   - Background bash/eval jobs now get readable id stems (`cargo-build-2`).
#     Kabmo treats every job id as an opaque string (it only compares them).
#   - Images resize by default at 1568px; the old `autoResize: false` opt-out is
#     not migrated by omp. Kabmo only serves the schema rows.
#
# Not adopted, deliberately: RichText chips (`$$IMG1$$`-style cites of images,
# pastes, attachments and models in a reply), the named-secret store and its
# `/secrets` prompt, the grouped `/login` picker (Kabmo renders the flat
# `get_login_providers` list), the draft-editor redo chord, the browser
# `select()` result shape and download/dialog helpers (Kabmo renders tool
# results, never drives omp's browser), ACP `_meta.intent`, `/slow`'s new
# `on|off` argument, `/sampling`, provider serving-engine detection and
# thinking probes (model-facing), and the parallel-tool scheduling change.
#
# 19.4.3 (2026-12-04): the schema's `source` line moves to 686 settings and the
# panel to 518 entries. Eleven panel rows are added: `tui.titlePrefix`
# (appearance/Display), `input.confirmClear` and `input.confirmInterrupt`
# (interaction/Input), `thinkingProgressUpdates` (model/Thinking),
# `providers.anthropic.cacheKeepalive` (model/Retry & Fallback),
# `live.sleepPrevention` (providers/Services, off|idle|display),
# `tools.approvalKeys` (interaction/Approvals, default|strict), the three
# `lsp.*` hardening rows (files/LSP, all true) and `task.peerMessaging`
# (tasks/Subagents, true). The `lsp.*` rows carry a `ui.condition`
# (`lsp*NotProject`) that upstream uses to hide them while editing a PROJECT
# scope; Kabmo's writer has no scope flag (user file), so `isConditionMet`
# treats those three guards as always true. Six additions carry no `ui` block —
# `launch.ownerNotifications`, `eval.envPassthrough.names`,
# `eval.envPassthrough.prefixes`, `task.maxEffortByModel`,
# `mcp.allowedServers`, `mcp.acpServers` — and reach neither panel.
#
# The RPC wire keeps its 78 commands and 312 definitions; additive only:
# `BashResult.outputIncomplete` (the native stream stopped early) and
# `inject` on `BtwParams`/`BtwRecordEvent` (a steering prompt for the main
# session). Kabmo never sends the RPC `btw` — its side question runs in its own
# `--no-tools` child — so both leaves are unread. `BUILTIN_TOOL_NAMES` (30),
# `MODEL_ROLES` and the slash registry (93 specs, 50 with a text-mode `handle`)
# are identical, so the TUI-only guard needs no row (`/session unpin` is a
# subcommand of an existing text-mode entry).
#
# The provider catalog adds ONE vendor id, `minimax-cn` (MiniMax China PAYG,
# `api.minimax.cn`, no `/login` flow). It joins `VENDOR_PROVIDER_IDS` so an
# import cannot present it as a user gateway, and its mark aliases MiniMax.
# MCP entries gain `platforms`; Kabmo's editor has no control for it but the
# item now round-trips the list, because a save through the form used to drop
# every key the form does not model.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - Extensions can answer a tool approval on the user's behalf. Kabmo answers
#     approvals through its own RPC/form path, never through an omp extension.
#   - `--only-mcp`, `mcp.allowedServers` and `mcp.acpServers` scope MCP servers
#     for a spawned session; Kabmo builds its own session MCP overlay and does
#     not pass those flags.
#   - `input.confirmClear`, `input.confirmInterrupt` and `tools.approvalKeys`
#     change TUI keystrokes; Kabmo has its own stop/clear/approval controls.
#   - `models.yml` gains `compat.supportsNoneToolChoice`; Kabmo edits model
#     overrides through a YAML document, which preserves unknown keys.
#
# Not adopted, deliberately: `agent://peers` detail and `--agent-name` (agent
# addressing), the workpool `freshAgents` option and eval env passthrough
# (eval kernels), the AutoQA consent preview, agent frontmatter `memory: false`,
# the RPC backpressure delta merge, the ACP first-update disconnect fix and the
# Windows bash path work (bug fixes in omp's own process), and the
# `mcp.acpServers` setting (ACP sessions are other harnesses, not omp).
#
# 19.4.4 (2026-12-04) is a fixes-only PATCH: no settings entry, RPC command or
# definition is added, removed or renamed. `rpc-wire.schema.json`,
# `builtin-names.ts`, `model-roles.ts`, `config/settings-defs.ts` and
# `config/all-settings.ts` are byte-identical to 19.4.3, and the slash registry
# and `MODEL_ROLES` did not move, so `tui-only.ts` needs no row. The schema's
# `source` line stays at 686 settings / 518 panel entries; the regenerated file
# changes only two descriptions — the Todo rows (`todo.reminders`,
# `todo.midRunNudges`) now say that turning reminders off also disables the
# mid-run nudges. The third upstream description edit (`tui.maxInlineImages`)
# reaches neither omp's panel nor this schema, because that row carries no `ui`
# block.
#
# The provider IDs are unchanged; only two `/login` display names moved
# (`opencode-zen` is "OpenCode Console", `umans` is "Umans AI"), and Kabmo
# renders the names omp reports, so the census and glyphs do not change.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - The RPC output spool now caps undelivered output at 128 MiB (segments
#     rotate at 16 MiB) and a closing writer fails after 30 s without progress,
#     so a client that stops reading stdout cannot fill the disk or wedge the
#     process. Kabmo always drains the child, and a failure arrives as a stderr
#     line plus exit code 1, which the harness already reports.
#   - A denied daemon socket (`EACCES`/`EPERM`) no longer makes bash/eval wait
#     for a daemon that cannot start.
#   - The Antigravity login refusal on RPC now points at the terminal UI for a
#     masked code instead of telling the user to retry; Kabmo runs logins in a
#     throwaway `--no-session` child and renders the message as it arrives.
#   - Parallel web search/read use the GA endpoints, model discovery sends the
#     model's own `reasoning_effort`, and the hashline/todo/find/ask messages
#     and prompts were corrected — all model-facing or omp-TUI text.
#
# Not adopted, deliberately: the browser relay heartbeat and native-host
# repair, the `/debug` artifact-cache scope, the prompt-history quarantine,
# the OSC 7577 launcher label, IRC folding in Tern, the notebook/edit and
# selective-commit fixes, the memory/cache and MCP notification repairs, and
# the model-hub chart — host-side, TUI or model-facing.
#
# 19.4.5 (2026-12-05) adds one panel row: `usage.refreshInterval`
# (providers/Services, `30s|1m|5m|off`, default `5m`), so the schema gains an
# entry and the source total moves 686 -> 688 (the other addition,
# `autolearn.maxTurns`, carries no `ui` block and stays config-only).
# `rpc-wire.schema.json` (78 commands / 312 definitions), `builtin-names.ts`,
# `model-roles.ts` and `settings-defs.ts` are byte-identical to 19.4.4, so no
# RPC or `tui-only` row moves. `models.yml` gains `fallbackImageCountBudget`
# (per-request image limit, default 5); it is a model-catalog file, not a
# settings row, and Kabmo does not render that file.
#
# New here is TUI navigation only: `/resume` folds a conversation's rewinds and
# retries into one row (Alt+E unfolds the branch tree), `/tree` gains a Branches
# graph (Alt+B, `app.tree.graph`), Tern's `/rewind` docks a split-point map, and
# `/` autocomplete ranks by frecency. `omp auth-broker status` names the local
# version, and every other entry is a fix inside omp (browser relay/PDF/popup,
# pty signal exit, Windows eval/ACP cwd, eval `log()` output, snapcompact text
# for DeepSeek V4.1 Flash, secret detection on mixed-script text, folded-ask
# highlight).
#
# 19.4.6 (2026-12-06) is a fixes-only PATCH: `rpc-wire.schema.json` (78
# commands / 312 definitions), `builtin-names.ts`, `model-roles.ts`,
# `settings-defs.ts`, `all-settings.ts` and the slash registry are
# byte-identical to 19.4.5, and the regenerated schema is byte-identical too
# (688 settings / 519 panel entries), so no settings row, RPC command or
# TUI-only guard moves. No provider id or `/login` display name moved either.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - `agent://` no longer answers "No final output yet" for a main agent or a
#     finished `/tan`. Kabmo renders a task notice's
#     `<preview full-output="agent://…">` as local preview text and never
#     resolves the handle, so the published report does not change what it
#     shows (`task-result-parser.ts`).
#   - "Background job limit reached" now names the running jobs' holders
#     ("Main" 20, "Scout" 12; N without an owner). Kabmo surfaces a failed
#     spawn's message as-is.
#   - A session waiting on a keyring prompt no longer holds `agent.db`'s write
#     lock, and the `database is locked` failure now names older sessions. That
#     is the failure a second Kabmo-spawned session used to hit; the fix is the
#     reason to take the release.
#   - The macOS `computer` `apps.open` result adds `inFrontOf` and the eval
#     result now carries the cell's `log()` lines; both are result text Kabmo
#     renders, not fields it parses.
#
# Not adopted, deliberately: the `/tree` Branches bookkeeping fix, `/resume`
# tree unfolding, the rewind sibling column and Tern's split-point map (omp's
# TUI navigation); the `omp auth key` rekey error output, browser relay
# ProcessSingleton naming, Ghidra console suppression, ACP Windows cwd,
# Windows resume speed and `process.connected` fixes, OSC 7577 resume ordering,
# bash builtin non-UTF-8 operands, background drag reporting, remaining find/
# compiler/compaction/subagent-report repairs (host-side, omp-TUI or
# model-facing); bare `mcp://` catalog listing and the Windows path secret
# detection (Kabmo has no `mcp://` reader and its composer never runs omp's
# paste detection).
#
# 19.4.7 (2026-12-06) adds ONE panel row: `exa.searchMode`
# (providers/Services, `lite|full`, default `lite`), so the source total moves
# 688 -> 689 and the panel 519 -> 520. `rpc-wire.schema.json` (78 commands /
# 312 definitions), `builtin-names.ts`, `model-roles.ts` and `settings-defs.ts`
# are byte-identical to 19.4.6, so no RPC command moves. The slash registry
# keeps its 93 specs and 45 text-mode handlers: `/move` gains the alias `cd`,
# which resolves to a text-mode entry, so `tui-only.ts` needs no row, and
# `/loop`'s description is the only other edit. The catalog keeps its 86
# provider ids and the `/login` roster is unchanged, so the provider census and
# its glyphs do not move.
#
# Adopted with code: the regenerated schema (the `exa.searchMode` row), and the
# `retry` field a running task job now carries — `{attempt, maxAttempts,
# remainingMs, errorMessage}`, which omp leads its own `wait` / `proc://` row
# with so a subagent that is only re-sending a failed request does not read as
# working (`job-progress.ts`).
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - An RPC session change during a goal continuation turn that waits on
#     background work no longer starts a second continuation turn into that run
#     (the run counts as active until its own `agent_end`). Kabmo's goal mode
#     rides omp's own continuation loop, and its live selection reads whatever
#     `goalContinuation` the session reports.
#   - An agent definition's `skills` allowlist narrows a subagent's skill set.
#     Kabmo's agent editor owns only name/description/model/thinkingLevel/tools/
#     spawns and rewrites those in place, so a `skills:` list survives an edit
#     untouched and is never silently dropped.
#   - ACP `session/list` hides never-prompted sessions and `session/close`
#     deletes them. Kabmo's import lists what the agent advertises, so a session
#     it never prompted is simply not offered.
#
# Not adopted, deliberately: the repeatable `--skill <path>` flag (Kabmo's own
# skill selection rides `--skills=`), the ACP `session/close` deletion and the
# `dropOnCloseIfEmpty` bookkeeping behind it, the daemon's `upgrade` refusal
# `reason` and its retry backoff (Kabmo never drives an omp daemon upgrade),
# the extension `getContextBreakdown` API and the `/context` breakdown it
# serves (Kabmo's context ring reads its own telemetry), the
# `renderGuidedGoalInterview` RPC kickoff (Kabmo refuses `/guided-goal`; it has
# no interview UI), `@path` expansion inside SYSTEM.md / APPEND_SYSTEM.md
# (Kabmo passes literal prompt text, never a path), the `:raw` beyond-end read
# notice, the yield malformed-JSON hint, `/export`'s quoted path, `functions.`
# as an eval alias, Exa's `lite` search default and the memory/cache fixes
# (host-side, omp-TUI or model-facing).
#
# 19.4.8 (2026-12-07) adds ONE panel row: `input.continueShortcuts`
# (interaction/Input, array, default `[".", "c"]`, options `.` and `c`), so the
# source total moves 689 -> 690 and the panel 520 -> 521. Its companion is the
# only RPC change: `get_state` now reports `continueShortcuts`, the texts a
# client may treat as a resume gesture. `rpc-wire.schema.json` keeps its 78
# commands and 312 definitions; `builtin-names.ts`, `model-roles.ts`,
# `settings-defs.ts`, `all-settings.ts`, the slash registry (93 specs / 45
# text-mode handlers), the provider registry and `provider-icons.ts` are
# byte-identical, so no command, provider id or glyph moves.
#
# Adopted with code: the regenerated schema, and the editor it needs — this is
# the first panel ARRAY with a non-empty `ui.options` that is NOT `ordered`.
# `RowEditor` used to send every non-ordered option array through the
# single-select `choices` branch, which would commit a string where
# `omp config set` expects an array; `OptionChips` (renamed from
# `OrderedChips`) now renders every option array and shows arrows only for
# `ui.ordered` keys. `RowEditor.test.tsx` covers both shapes.
#
# Not adopted, deliberately: the shortcut behavior itself. Kabmo's composer has
# no `.`/`c` resume gesture and keeps sending those as ordinary prompts; the
# setting row still rides omp's own config, where it controls omp's TUI.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - RPC prompts aborted or removed from the queue now get their own
#     `prompt_result`, and a cost-cap refusal answers `error` with code
#     `cost_cap`, instead of receiving a later run's result. Kabmo's frame fold
#     already suppresses non-invoking `prompt_result` frames, so the fix only
#     removes a mis-attributed result.
#   - `waitForSettled()` now waits for session changes and RPC clients receive
#     `session_settled` after an unsettled state becomes settled. Kabmo folds
#     `session_settled` to release its generating flag and probes `isSettled`
#     for its own settle gate.
#   - JSON mode, RPC and ACP escape Unicode line separators in tool output, so
#     Kabmo's line-based NDJSON reader cannot split one record.
#   - Sessions without an agent ID no longer see another agent's evicted
#     background-job records, and a failed reload/switch no longer lets another
#     omp process take over the session. Host bookkeeping; Kabmo reads whatever
#     the session reports.
#   - An invalid `models.yml` entry is reported and skipped while valid provider
#     URLs, keys and headers survive. Kabmo's provider editor writes through
#     omp's config path and shows its answer as-is.
#   - ACP `propose` waits for approval without a 60s timeout or duplicate
#     dialogs, and a background `task` agent messaged after its first run
#     reports progress on the original call. Kabmo consumes those frames
#     unchanged.
#
# Not adopted, deliberately: `omp browser-relay chill`, `tab.id`/`tab.ref`
# element methods and the browser-relay install/launch fixes, Apple Universal
# Clipboard RTF handling, Tern's status bar / What's New / word completion,
# `edit`'s >4 MB syntax-check skip, the bash/pgrep/rm/lsof/rsync native fixes,
# the `yield` and hashline edit fixes, restored-subagent effort caps, the
# GitLab OAuth hint, `conflict://` resolution retention, SQL/Redis session
# cleanup, `ask` row-label rendering, the tool-gating prompt-cache fix, OSC 133
# navigation, Bifrost judgment routing/cost, background-compaction retries,
# pi-tui width/measure fixes, mnemopi memory-link trimming, `pi-wire`'s
# `TspCardProps` icon/meta and `stringifyJsonLine` — host-side, omp-TUI,
# pi-wire or model-facing.
#
# 19.4.9 (2026-12-08) RETIRES one panel row and adds two, plus one config-only
# record: `encourageEdits` is gone (the system prompt now always forbids python
# edits, and omp's loader deletes a stale key), `relocateForeignReasoning`
# (model/Thinking, boolean, default false) and `task.pendingJobs`
# (tasks/Subagents, `handoff|block`, default `handoff`) are new panel rows, and
# `task.agentMcp` (record, `protocolDefault` rpc/acp) carries no `ui` block. The
# source total therefore moves 690 -> 692 and the panel 521 -> 522.
# `rpc-wire.schema.json` keeps its 78 commands / 312 definitions,
# `builtin-names.ts`, `model-roles.ts`, `settings-defs.ts`, `all-settings.ts`,
# `model-registry.ts` and `provider-icons.ts` are byte-identical, and the
# provider catalog keeps every id, so no command, provider id or glyph moves.
# The slash registry keeps its 93 specs:
# `/debug` gains subcommands and `allowArgs`, `/secrets rm` accepts `#<n>`, and
# `/branch` is reworded — all still `handleTui`-only, so `tui-only.ts` needs no
# row.
#
# Adopted with code: the regenerated schema, and omp's new `job_result` session
# entry. A `bash`/`eval` call that returns while its background job runs
# persists the call's "running" result, and 19.4.9 appends the job's LAST frame
# as `{type:"custom", customType:"job_result", data:{toolCallId,toolName,
# result}}` when it settles. Kabmo's live card was already settled by
# `tool_execution_update` frames, but the session reload ignored the entry and
# kept showing the early snapshot forever; `collectToolOutputs` now folds it
# with the live fold's precedence (an empty text or an absent details bag keeps
# what the call carried), and `session-parse/job-result.ts` reads it.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - `cancel_subagent` and `steer_subagent` now reach an agent an extension
#     runs elsewhere (no local session): cancel publishes its tombstone, steer
#     goes through the extension's `onMessage`. Kabmo sends both commands
#     unchanged and shows whatever answer the RPC returns.
#   - With `task.pendingJobs=handoff` (the default) a subagent that ends with
#     running bash jobs returns at once and hands them to the parent, naming
#     them in the result text and in `details.handedOffJobs`; Kabmo reads the
#     job list the session reports and renders the result preview as text.
#   - `ask` forms can now carry images pasted into free-text answers; the RPC
#     `form` reply may include an `images` map beside `data`/`notes`. Kabmo's
#     form UI never attaches images, so its reply and the result text are
#     unchanged.
#   - `read` now translates foreign range arguments (`offset`/`limit`,
#     `start_line`/`end_line`, `range`, …) into `path` selectors instead of
#     ignoring them. Kabmo renders the call's output and keeps its args as-is.
#   - ACP plan mode uses the configured `plan` role model and thinking effort
#     while planning, then restores the selection; Kabmo reads the model
#     changes the session reports.
#   - `history://` omits agent reasoning unless the reading model asks for it,
#     and auto-named background jobs get a numeric suffix (`test-1`). Kabmo
#     renders both as reported.
#   - The retired `encourageEdits` key is deleted from a config that still
#     carries it, so a saved value cannot keep a row alive that the binary
#     would refuse.
#
# Not adopted, deliberately: the Work Tape's per-program `bash` breakdown
# (`TspTapeCommand` and shell-trace comparison), warm-python prefetch
# (`PI_DISABLE_WARM_PYTHON`), `/debug <tool>` and the debug menu, the retry
# status line and `/debug request` tracing, extension async jobs
# (`ctx.startAsyncJob`) and agents (`ctx.startAgent()`), per-agent `mcp:`
# definitions and `task.agentMcp` scoping (Kabmo's agent editor rewrites only
# name/description/model/thinkingLevel/tools/spawns, so a `mcp:` list survives
# an edit untouched), Tern's calendar heatmap/scorecard/treemap/scatter/Sankey
# charts, the Secret-detected "Not a secret" paste and `/secrets rm #<n>`, and
# the provider/terminal/ACP fixes that never leave omp's host — host-side,
# omp-TUI, pi-wire or model-facing.
#
# 19.4.10 (2026-12-09) is a BREAKING release upstream: the Bash tool no longer
# accepts `async` (a call returns when its command does; `cmd &` leaves it
# running, and bash/eval share a 60-second foreground window), and
# `async.enabled`, `bash.autoBackground.*`, `eval.autoBackground.*` and
# `bash.reapBackground` are gone. omp's loader deletes a stale key, so Kabmo
# must not offer one.
#
# The schema loses four panel rows (`async.enabled`,
# `bash.autoBackground.enabled`, `bash.reapBackground`,
# `eval.autoBackground.enabled`); the two `*.autoBackground.thresholdMs` records
# it also loses were config-only. It gains six panel rows plus two config-only
# records:
#   - `composer.predictionTimeoutMs` (interaction/Input, number, default 15000,
#     gated on `composerPredictionsEnabled`);
#   - `compaction.idleMethodOrder` (context/Compaction, ordered array, default
#     `["spotlight","shake"]`) and `compaction.spotlightTargetTokens`
#     (context/Compaction, number, default 64000);
#   - `task.maxIdleAgents` (tasks/Subagents, number, default 16);
#   - `browser.relayBrowser` (tools/Grep & Browser, enum
#     `auto|chrome|chrome-beta|chrome-dev|chrome-canary|chromium|brave|helium`,
#     default `auto`);
#   - `dev.perfSampling` (tools/Developer, boolean, default false);
#   - config-only `hindsight.conversationTags` and
#     `task.agentCacheRetentionOverrides`.
# The source total therefore moves 692 -> 694 and the panel 522 -> 524.
# `compaction.methodOrder` gains `spotlight` and `smolscan` between `handoff`
# and `soft`, and its option descriptions changed.
#
# `rpc-wire.schema.json` keeps its 78 commands and moves 312 -> 315 definitions:
# the two advisor frames (`advisor_catchup_start` with `advisors`, and
# `advisor_catchup_end`), `PublishedShellJob`, `Usage.tokensMissing`,
# `session_stats.tokensMissingCalls` and `BashResult.backgroundJobs`.
# `builtin-names.ts`, `model-roles.ts`, `settings-defs.ts`, `provider-icons.ts`,
# `registry.ts` and `models-config.ts` are byte-identical. `model-registry.ts`
# changes only account-coverage discovery and `all-settings.ts` only imports the
# new perf domain, so no provider id or glyph moves. The slash registry adds
# `/perf` (it carries a text-mode `handle`, so it is a real RPC command and must
# NOT join `tui-only.ts`); `/compact` completion narrows to the live methods,
# and `/annotate`, `/shake` and `/session` changed their own behavior.
#
# Adopted with code: the regenerated schema, the removal of the documented extra
# `bash.autoBackground.thresholdMs` (a row for a key the binary rejects), a
# `bash` card chip for `details.backgroundJobs` — a `cmd &` command can exit 0
# while its jobs still run, and the exit code alone hid them — and the vendored
# plan/goal prompt templates, which now use omp's Liquid `{% if %}` tags instead
# of the old Handlebars spelling. `renderPrompt` handles the flat conditionals
# and the `"todo" in tools` membership check so no tag reaches the model as
# literal text. The release tests pin the new rows and the retirements.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - `advisor_catchup_start` / `advisor_catchup_end` name advisor review at a
#     turn boundary. Kabmo ignores advisor frames today (they have no timeline
#     surface) and the run still settles on `agent_end`.
#   - `Usage.tokensMissing` and `session_stats.tokensMissingCalls` say a
#     provider reported no token counts. Both are optional, and Kabmo renders
#     usage as reported instead of synthesizing a zero.
#   - A `cmd &` job is named in the call's output (`proc://<id>`) and the job's
#     settled frame is still the 19.4.9 `job_result` entry Kabmo folds.
#   - The `wait` tool's new elapsed/output tails and service-name wake keep the
#     same `details.jobs` shape the renderer already reads.
#   - Extension widgets and `onTerminalInput` are scoped per conversation;
#     Kabmo installs no such extension widget.
#   - Ask swipe keys, Spotlight/smolscan compaction engines, `omp spot`,
#     `omp render-system`, `omp session import-claude`, `/perf`'s report, the
#     browser-relay CLI, EPUB/PPTX/XLSX conversion and the provider/terminal
#     fixes never leave omp's host — host-side, omp-TUI, pi-wire or
#     model-facing.
#
# 19.4.11 (2026-12-10): the schema's `source` line moves 694 -> 696 settings and
# the panel to 525 entries — 696 is also what `omp config list --json` answers.
# The ONE panel row is `display.stepSummaries` (appearance/Display, boolean,
# default false), which captions each tool-calling step with a request to the
# tiny role's model. It carries the NEW `ui.condition` `tokenUsageShown`, so
# `isConditionMet` gained an arm: upstream hides the row while
# `display.showTokenUsage` is off, and the default arm would have kept it
# visible with its parent switched off. The other addition, `enabledExtensions`
# (array, default `[]`), carries no `ui` block and reaches neither panel.
# `rpc-wire.schema.json` is byte-identical (78 commands / 315 definitions), as
# are `builtin-names.ts`, `model-roles.ts`, `settings-defs.ts`,
# `all-settings.ts`, `model-registry.ts` and `provider-icons.ts`. The slash
# registry's command and TUI-only name sets did not move — only `/resume`'s
# inline hint gained `@agy` — so `tui-only.ts` needs no row, and `/login`'s
# provider roster is unchanged.
#
# Breaking upstream, not adopted: a `disabledExtensions` list in a project
# config or a `--config` overlay now ADDS to the global list instead of
# replacing it, and the new `enabledExtensions` re-enables an id a lower layer
# disabled. Kabmo toggles the GLOBAL list (`getOmpConfigPath`) and labels a row
# from that list alone; a project layer's allowlist is hand-written, has no
# control here, and survives the atomic YAML write.
#
# `omp update` now installs only builds whose signed manifest verifies (size and
# checksum) and refuses a build without one, and `--force` no longer downgrades
# to a build older than the running one. Kabmo runs `omp update` unchanged and
# still reads "Already up to date" (case-insensitive) as the success that
# recycles nothing.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - ACP `session/cancel` sends terminal `failed` updates for open tool calls,
#     so a cancelled ACP turn ends its cards instead of leaving them spinning.
#     Kabmo renders the frames it receives, unchanged.
#   - Starting or resuming a session no longer hangs on an unresponsive network
#     mount: repository lookup times out after five seconds, which is the reason
#     to take the fix.
#   - A session file resumed under a named profile selects that profile and
#     rejects a conflicting `--profile`; Kabmo passes `--resume` and a profile
#     only when the operator picked one.
#   - Tool approval prompts pause the Bash timeout while the operator decides,
#     and `/login` shows the full sign-in URL for grouped providers — host-side
#     and TUI text Kabmo renders as it arrives.
#
# Not adopted, deliberately: the step captions themselves (Kabmo's timeline has
# no caption row, and each one spends a tiny-role request), the
# `enabledExtensions` allowlist, Antigravity (`@agy`) session import, the
# `/tree`, `/rewind` and `/resume` lane and nesting fixes, `/fork` pane
# handling, local ONNX title-model loading, the `/extensions` layer fix, Windows
# Terminal cell-size image layout, and the remaining host-side, omp-TUI or
# model-facing repairs.
#
# 19.5.0 (2026-12-11): the schema's `source` line moves 696 -> 697 settings and
# the panel 525 -> 526 entries. It RETIRES `relocateForeignReasoning` (the
# system prompt no longer carries foreign reasoning into Claude tool results)
# and adds two panel rows: `providers.anthropic.dumpRefusals`
# (providers/Privacy, boolean, default false) and
# `providers.webSearchProviderChoice` (providers/Services, boolean, default
# false). Neither carries a `ui.condition`, and `settings-defs.ts` is
# byte-identical, so `isConditionMet` needs no arm. Three defaults move:
# `providers.anthropic.cacheKeepalive` false -> true (Claude subscriptions keep
# their cache warm), `compaction.idleEnabled` false -> true (cold sessions
# compact before the next prompt) and `edit.mode` hashline -> sloppy.
#
# `rpc-wire.schema.json` is byte-identical (78 commands / 315 definitions), as
# are `builtin-names.ts`, `model-roles.ts`, `all-settings.ts`, `registry.ts` and
# `provider-icons.ts`. The slash registry keeps every command name and every
# `handleTui` classification (only the `available-commands` projection narrowed
# its subcommand fields, a TUI display change), so `tui-only.ts` needs no row.
# The provider catalog keeps every id, so the census and glyphs do not move.
#
# Two upstream changes DO reach a Kabmo surface, each fixed with the bump:
#   - **The default edit payload is `sloppy`, not hashline.** An `edit` call now
#     sends `input: "@@:open PATH\n@@:find\nold\n@@:rep\nnew"`, so Kabmo's
#     hashline-only parser named no target and the changes journal snapshotted
#     no file (a post-result path fallback never revives the before-snapshot).
#     `session-core/sloppy-patch` mirrors the native grammar
#     (`crates/edit/grammars/sloppy.lark`: `@@:begin`/`@@:open`, `@@:find`,
#     `@@:rep`/`@@:repn`, `@@:before`/`@@:after`, `@@:end`, column-zero
#     headers, one-backslash escaping, JSON-quoted paths, the `all` suffix
#     refusal), the target falls back to it in the message parser, the phrase
#     table and `resolveTargetFile`, and the Edit card draws the anchor and
#     replacement rows until `details.diff` arrives. `patchPaths` now reads
#     sloppy, hashline and the old `*** Edit File:` dialect, which also closes
#     the same gap for hashline edits recorded under 19.4.x.
#   - **omp no longer writes a per-session lease.** 19.5.0 moved ownership into
#     its single per-user daemon and DELETED `getSessionOwnersDir()` and the
#     `<id>.lock` files; with no daemon running (Kabmo never starts one)
#     `claimSession` protects only one realm and `probeSessionLeases` answers
#     "free". Kabmo's cross-instance guard therefore silently stopped firing —
#     two instances could resume one file and split the conversation. Kabmo now
#     takes its OWN `<id>.kabmo.lock` in the same directory for the session's
#     lifetime (`acquireSessionLease`, released by the wrapper's destroy, the
#     kernel releasing it on a crash), probes omp's legacy `.lock` first and
#     then its own, and maps a Kabmo holder by server pid instead of by parent.
#     The distinct suffix matters: an omp 18.5–19.4 child would read a shared
#     name as "owned elsewhere" and fork.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - Idle compaction is on by default. Kabmo folds the same compaction frames
#     it always did; a cold resume's `[cold]`/snowflake marker is TUI text.
#   - `@mcp:` becomes `@int:` and the theme symbol `mention.mcp` becomes
#     `mention.integration`. Kabmo's composer owns its `@` picker and never
#     parses omp's internal-URL mentions; a model-facing prompt may carry the
#     new spelling, which is text it renders.
#   - `get_session_lease` still answers, now from the daemon-backed broker; it
#     reports "free" without a daemon, which is why the guard no longer reads
#     the RPC instead of a file lock.
#   - Anthropic subscription replies no longer continue automatically after a
#     server pause; a partial reply arrives as a normal answer, which Kabmo
#     renders.
#   - The MCP tool-schema fix for a parameter named `properties` removes a
#     Codex rejection; Kabmo renders the error or the turn as reported.
#   - pi-ai dropped `StreamOptions.relocateDemotedReasoning` (and with it the
#     "Carry Foreign Reasoning to Claude" toggle) and added
#     `StreamOptions.dumpRefusals`, which the new row gates. Kabmo sets neither
#     option: provider config is omp's, and the dump is its own log file.
#
# Not adopted, deliberately: the prompt-cache refresh split (`prewarm`/`replay`
# axis, `promptCacheRefresh`, `claudeCacheKeepaliveHeldUntil`), the refusal dump
# itself, `Agent.continue(firstRequestEffort)` and the dropped
# `relocateDemotedReasoning` (model/host plumbing), per-request search-engine
# choice (model-facing; the setting row is offered), `/handoff --local`,
# slash-command running from the TUI draft, live `/tan` cards, the job-detail
# context menu, Tern's rewind branch comparison, the move-folder picker, the
# Codex/Claude/Antigravity import polish, `omp mv` across filesystems, the
# judgment-cache/UI-stall fixes, the Windows headed Chromium window, the signed
# install manifests and WebKit verification, and the remaining host-side,
# omp-TUI or model-facing repairs.

# 19.5.1 (2026-12-11): the schema's `source` line moves 697 -> 698 settings
# and the panel stays at 526 entries. The one addition,
# `mnemopi.denseMinCosine` (vector-only memory recall's cosine floor), carries
# no `ui` block, so neither omp's panel nor this schema offers it; the file
# changes two descriptions instead — `providers.maxInFlightRequests` now names
# the auth rule's plan cap its per-credential limit may lower but never raise,
# and `browser.enabled` says it also gates URL reads' headless fallback.
# `settings-defs.ts`, `all-settings.ts`, `model-roles.ts` and
# `tools/builtin-names.ts` are byte-identical, so `isConditionMet` needs no arm
# and the tool census does not move.
#
# `rpc-wire.schema.json` keeps its 78 commands and 315 definitions; the ONE
# wire change is ADDITIVE, an `approval` boolean on the select dialog request,
# and `rpc-mode` forwards it from the `select` branch `requestApproval` takes
# on RPC (its RPC UI context has no `approve`). `frames.ts` and `rpc-types.ts`
# agree with the generated artifact. The slash registry keeps every command
# name and every `handleTui` classification, so `tui-only.ts` needs no row.
#
# The provider catalog adds `coralbricks-subscription` (the flat-rate
# CoralBricks lane — its own id so its one-in-flight slot limit and seeded
# roster never leak into the metered `coralbricks` gateway, `/login` name
# "CoralBricks Subscription", logo `coralbricks`), grouped with metered
# CoralBricks in the login order. Kabmo's vendor census gains both ids — the
# metered one shipped earlier and was missing — so an import never offers
# either as a user gateway. No CoralBricks art is vendored, so both draw the
# initials fallback rather than another brand's mark.
#
# Adopted with code: the regenerated schema; the `approval` marker as the
# AUTHORITATIVE word in `isApprovalGateFrame` (the title/choices shape stays
# for every older omp), forwarded to the dialog's header and body; the Read
# card's refusal to lazy-load a working-tree file for a `read rev` result it
# does not have, with the revision named in its header; and the vendor census
# rows.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - `read rev` and `git://status`/`git://log`/diff ranges are tool output
#     Kabmo renders as text; it implements no `git://` reader and its composer
#     owns its own `@` picker instead of omp's internal-URL mentions. A large
#     `git://` patch spilling to `local://<N>.log` arrives as the artifact the
#     result text names, which the card already opens.
#   - `omp -p --output-schema` and `-p --wait-async` are print-mode launch
#     options. Kabmo's only print-mode caller runs `--no-tools`, so it starts
#     no shell jobs and has nothing to wait for.
#   - An ACP `session/prompt` failure now carries the provider's own message,
#     and a stalled response stream keeps text it already showed while
#     discarding unfinished tool calls. Both are the frames/text Kabmo renders.
#   - Saved `wait` results no longer include live bash widgets; Kabmo reads the
#     result's text and `details`, unchanged.
#   - Hiding thinking blocks while a reply streams is omp's TUI drawing; the
#     RPC frames Kabmo folds are not gated by `hideThinkingBlock`.
#   - The fallback-model return to primary, the `cache_hit` scoping to main
#     turns, the plan-mode journal and ACP reopen, Homebrew cleanup, Hindsight's
#     end-of-session retry and control-token session titles are host, TUI or
#     model plumbing.
#
# Not adopted, deliberately: the CoralBricks slot broker and per-credential
# in-flight cap (omp's own provider plumbing; the settings row is offered),
# `--output-schema`, JS eval's per-call `{ signal }`, Snapcompact frames on the
# Google Interactions endpoint, the task agent-list model overrides, ACP plan
# reopen, `/resume`'s TUI lanes, the status line's thinking marker and
# `cache_hit` rate, HTML session exports, `history://current` parameters,
# experimental context rollover, mid-session tool-catalog refresh, Tern's
# rewind double-Escape, and the remaining host-side, omp-TUI or model-facing
# repairs.

# 19.6.0 (2026-12-13): the schema's `source` line stays at 698 settings and
# the panel at 526 entries, but two rows are REPLACED. `display.showTokenUsage`
# and `display.showTurnTime` are gone; `display.usage.enabled` (boolean,
# default true) and `display.usage.items` (array of 12 turn/request items,
# default turn.time/turn.tokens/turn.cost) arrive, and omp migrates the old
# boolean pair into `items` itself. `display.stepSummaries` moves from
# `tokenUsageShown` to `requestUsageShown` (usage on AND a request-scoped item
# drawn). Kabmo's condition table reads the generated schema's default when
# config.yml holds no value, so a fresh install keeps the rows visible.
#
# `rpc-wire.schema.json` keeps its 78 commands and moves 315 -> 316
# definitions: an `AudioContent` block (base64 audio, mimeType, optional
# format/sampleRate/durationSeconds/sourcePath) joins UserContent and
# ToolResult's `audios`, and `persistent` joins every thinking selector.
# `rpc-types.ts` and the command map are unchanged.
#
# `video_read` joins omp's HIDDEN_TOOL_NAMES (native, model-gated), so the
# phrase table names it instead of "Running video_read".
#
# Adopted with code: the regenerated schema; the panel's `usageLinesShown` /
# `requestUsageShown` conditions; `persistent` in the agent thinking selectors,
# the model-ladder order, the models.yml effort validator and the advertised
# provider ladder; the `/precise` TUI-only guard; Google AI Ultra's shared
# allowance with its `modelUsages` carried through `omp usage --json` into the
# quota card; and the `video_read` phrase.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - `read` loses its `rev` parameter; `git://show/<rev>:<path>` replaces it.
#     `git://` is a virtual path here (never resolved against the worktree),
#     and the 19.5.1 `rev` guard stays because a session already recorded with
#     it still carries that input.
#   - ACP edit `tool_call` locations now carry `firstChangedLine`. Kabmo's ACP
#     mapper forwards a location's PATH as the card target and never draws a
#     line, so the new field has no surface to reach.
#   - Audio attachments are new wire content. Kabmo extracts images only and
#     ignores other blocks, and it has no audio attachment surface (dictation
#     is its own pipeline), so nothing renders differently.
#   - `display.usage.*` drives omp's own TUI/status usage lines; Kabmo's
#     timeline renders omp's RPC/ACP frames, not those rows.
#   - Google AI Ultra's one-account bucket changes `omp usage`'s TEXT capacity
#     line and the CLI's per-model meters; the JSON still carries one limit
#     plus `modelUsages`, which the panel now shows.
#   - `/fast` and `/ultrafast` refusals now report failure to ACP hosts; the
#     command result is text Kabmo already renders.
#   - `git://show`, HTML session exports, the ACP rule/context reread, idle
#     compaction and usage-fetch repairs are host/TUI plumbing.
#
# Not adopted, deliberately: `video_read` execution itself (it is gated on a
# model that supports native video, and the phrase is the only surface Kabmo
# would otherwise see), audio attachment playback, `/precise` as a Kabmo mode
# toggle, and the remaining host-side, omp-TUI or model-facing repairs.

# 19.6.1 (2026-12-14): the schema's `source` line stays at 698 settings and the
# panel moves 526 -> 525 entries. `out.enabled` is GONE with the `out://`
# mid-turn reply channel (the internal URL, its prompt and its write policy are
# removed upstream, and `replies` leaves the bash/eval details); Kabmo read
# neither the row nor the field. `wait.watchdog` is mentioned by the release
# notes but is not a registered setting, so it has no panel row.
#
# `rpc-wire.schema.json` is BYTE-IDENTICAL to 19.6.0: 78 commands and 316
# definitions, every frame unchanged, so no RPC surface moved.
#
# One session-file addition: `model_preset`, the preset a session is on with
# its unsaved role/thinking edits. The transcript loader ignores non-message
# entries, and the tree's unknown-type arm already draws `[type]` as a meta row,
# so neither surface drops a turn.
#
# `/modelpreset switch` now sets `modelPreset` for NEW sessions instead of
# rewriting `modelRoles`; a session remembers its preset by name, and the
# preset's roles override config for the roles it names, with `null` unsetting
# one. Kabmo's presets are its own table writing `modelRoles`, and it does not
# own `modelPreset`, so the native key stays untouched; the Settings panel is a
# config editor either way and the chat footer keeps reading the session's own
# `model_change`. A `cfg://` write diverted into a preset marks the card with
# `details.presetEdit`; Kabmo's Write card draws no detail badge.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - `/clear` no longer lets earlier history resurface during exit recovery,
#     retries or checkpoint restoration; the loader already slices at the last
#     `reset_boundary`.
#   - A wait interrupted by news keeps its card open upstream; Kabmo's Wait
#     panel already renders `details.interrupted` and the job list.
#   - Bash/eval file moves arrive as one `edit` card with `sourcePath`/`move`;
#     Kabmo never renders a call's `details.changes`, only its own card.
#   - Binary bash output no longer becomes spurious image attachments; Kabmo
#     had no binary-output path to lose.
#   - Extensions gain `ctx.ui.searchSelect`, which falls back to `select`/
#     `input` on RPC and ACP; Kabmo speaks those `extension_ui_request`
#     methods, never a live-search host call.
#   - Transient errors marked `x-should-retry: false` skip retries and go to
#     the fallback chain; the retry/fallback frames Kabmo folds are unchanged.
#   - Shared-subagent worktrees, prompt preludes, side-request cache markers,
#     and the TUI's callouts/details/tabs markdown are host or TUI plumbing.
#
# Not adopted, deliberately: the native `modelPreset` surface (Kabmo's presets
# are its own table, see `packages/kabmo-app-contracts/src/model-roles.ts`),
# shared-working-tree orchestration, extension live-search UI, and the TUI
# markdown renderer.

# 19.7.0 (2026-12-15): the schema's `source` line moves 698 -> 707 settings and
# the panel 525 -> 534 entries. `provider.appendOnlyContext` is GONE (stable
# prompt and tool definitions are the default, and obsolete values are dropped
# on load); Kabmo never writes or reads the key. Ten panel rows arrive:
# `composer.bar` (ordered array, 21 options), `images.evictionStep` (number,
# options 0/10/25/50), `context.applyToolChangesImmediately`,
# `computer.agentCursor`, `providers.geminiStreamToolArguments`, and the five
# live voice rows `live.inputDevice`/`outputDevice` (runtime options) and
# `live.echoCancellation`/`noiseSuppression`/`autoGain` (default ON). `live.voice`
# changes default `sol` -> `""` (the ChatGPT account's voice) and its option
# list is the new 26-voice catalog. No new `ui.condition` arrives; the ten tabs
# are unchanged.
#
# `rpc-wire.schema.json` keeps 78 commands and 316 definitions; the only wire
# change makes `voice` optional on `LiveStartResult` and `LiveConnectResult`
# and updates the `live_start` doc. Kabmo does not issue `live_*` commands, so
# no contract moves.
#
# The slash registry gains ONE entry, `refresh`, with a text-mode `handle`
# (RPC executes it through `executeAcpBuiltinSlashCommand`), so `tui-only.ts`
# needs no row; `/live` stays TUI-only and guard-present. Session files gain
# three `custom` entry types — `committed-head` (replay state), `live-transcript`
# and `live-call` — none with `content`, so the JSONL loader ignores them and the
# tree's unknown-custom arm already draws `[custom]` as a meta row.
#
# ACP tool approvals change shape: ordinary approvals now arrive as
# `session/request_permission` PATCHES linked to the already-published call
# (toolCallId + rawInput + locations, no title or kind), and an unpublished
# approval uses an `omp-side:<uuid>` id followed by a status-only
# `tool_call_update` when it settles. Kabmo now fills the missing kind/title
# from the open card its toolCallId names (so the composer's access tier still
# auto-approves read/write tiers and the dialog stays titled), keys a standing
# "always allow" grant by the ACP `locations` path when rawInput carries only a
# sloppy patch (`{input}`), and drops a status-only `tool_call_update` for a
# call it never drew instead of minting a phantom `tool` card.
#
# Checked and needing no code: `edit` rejects unknown `@@:` headers (including
# the retired `@@:begin`/`@@:end`) and accepts `*** End Patch` after `@@:open` —
# Kabmo's sloppy parser already reads old `@@:begin`/`@@:end` payloads for
# existing transcripts and handles `*** End Patch`; `details.rejected` on a
# partially applied edit still arrives with the diff and error output Kabmo's
# Edit card draws. `ask` OptionNote gains `unchosen` (Kabmo draws answers, not
# option notes). `wait` details gain `expired` (Kabmo derives the idle badge
# from the output sentence and keeps rendering `interrupted`). `find` coverage
# gains an `expired` counter and narrows `unavailable` (Kabmo draws no coverage
# badge). Large bash/eval file batches are a TUI `changes` card only;
# `details.changes` is unchanged, so `session-changes` is unaffected.
# Background-job `deadlineAt` is ignored by Kabmo's proc rows. Model presets'
# runtime isolation, `cfg://` preset-save notices, provider display names,
# Bedrock discovery, friendly usage names and `/live` audio/transcript changes
# are host/TUI plumbing.
#
# Not adopted, deliberately: `/live` pickup mid-session and device pickers, the
# Tern composer bar, ask-form note editing, consecutive-wait card folding, the
# computer-use TUI cursor/annotations, and `/refresh` as a Kabmo control.

# 19.7.1 (2026-12-17): the schema's `source` line moves 707 -> 708 settings
# while the panel stays at 534 entries. The addition,
# `providers.antigravity-cli.conversationSweep` (boolean, default true), carries
# no `ui` block — a config-file switch for daily deletion of agy conversations
# untouched for 14 days — so neither omp's panel nor this schema offers it.
# Two descriptions change: `speech.cloud` names `xiaomi-tts` beside
# `openai-speech`/`xai-tts`, and `context.applyToolChangesImmediately` says
# `/reload` instead of `/refresh`.
#
# `rpc-wire.schema.json` keeps 78 commands and 316 definitions; the ONE wire
# change is ADDITIVE: `toolCallId` and `parentToolCallId` join the select
# dialog request an RPC tool approval arrives as, naming the call the gate
# controls (and, for an eval cell or `bash` tool command, its enclosing call).
# Kabmo mirrors both on `ExtensionUiDialogRequest`; its modal gate still draws
# from the title and keeps the modal even when the id matches an ask call.
#
# The slash registry replaces `/reload-plugins` with `/reload keep` and renames
# `/refresh` to `/reload` (`refresh` stays an alias), and adds `/wrapped` as a
# `handleTui`-only entry. Kabmo's live reload now sends `/reload keep` — the
# same plugin/skill re-read without the prompt-cache break — and `tui-only.ts`
# guards `/wrapped` so a typed one is refused instead of reaching the model as
# literal prose. `/reload` and `refresh` carry a text-mode `handle` and stay
# RPC-capable.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - `read` renders PDF pages as images (native rasterizer, then pdftoppm or
#     mutool, then Chromium) and accepts `?q=` JSON selectors on `git://show`
#     and other internal URLs. The Read card already paints a result's image
#     blocks and every other result as text.
#   - `task` accepts `wake: "each" | "all"` and batches background results; the
#     `wait` details keep their `{ op, jobs }` shape Kabmo's Wait panel reads.
#   - `tts` accepts `xiaomi-tts` models; Kabmo's speech settings are its own
#     engines, and the schema description above is regenerated.
#   - `models.yml`/`modelOverrides` maxTokens now clamps OpenAI-family output to
#     the authored ceiling; that is omp's request builder, not a Kabmo path.
#   - `splitBtwInject`'s export path is a package-internal import; Kabmo imports
#     no upstream omp package.
#
# Not adopted, deliberately: `/wrapped` as a Kabmo surface, Tern composer
# attachment editing and Wrapped, on-card placement of an RPC approval (Kabmo's
# approval gate stays the modal), batched task wake as a Kabmo control, and the
# remaining host-side, omp-TUI or model-facing repairs.

# 19.8.0 (2026-12-18): the schema's `source` line moves 708 -> 709 settings and
# the panel 534 -> 536 entries. Two panel rows arrive, both without a
# `ui.condition`: `providers.stencilDeltaTunnel` (boolean, default true,
# providers / Protocol — the WebSocket delta tunnel for omp pass requests) and
# `spotlight.model` (string, default `whiskers-latest`, options
# `whiskers-latest` / `whiskers-1.0.0`, tools / Developer — the Spotlight
# ranker; a custom endpoint takes a bare model id). `omp config list --json`
# answers 709 keys. `auth.unpausedProviders` now offers `yolo-auto` with
# "Yolo-Auto shut down on 2026-12-18." because the scheduled pause date passed;
# the generator records the pause reason active at generation time.
#
# `rpc-wire.schema.json` is BYTE-IDENTICAL to 19.7.1 (78 commands, 316
# definitions), as are `builtin-names.ts`, `model-roles.ts` and the slash
# registry, so no RPC command, frame or TUI-only guard moves.
#
# Upstream promotes the omp pass to a full model provider: `providers/stencil.kdl`
# adds the `stencil` provider (dynamic roster, native per-vendor wires) and
# `stencil-systemone` joins the runner APIs and `ApiSchema`; the login name drops
# "(invite only)" and Stencil moves to the first `/login` row. Kabmo's API list
# had drifted from `ApiSchema` (missing `google-decisions`, `liquid-systemone`,
# `nace-systemone`, keeping retired `google-gemini-cli`), so `PROVIDER_APIS` and
# `models.yml` validation now read one exact table that includes
# `stencil-systemone`; `stencil` joins `VENDOR_PROVIDER_IDS` so provider import
# never offers the omp pass as a user gateway.
#
# Usage and saved resets need no new parser: the stencil usage adapter answers
# the same `UsageReport`/`UsageLimit` shape (two percent windows labelled
# "omp pass", window ids `5h` / `7d`), and `omp usage reset` reports the
# `stencil` provider with `stencil:5h` / `stencil:7d` clears. The Saved Resets
# copy now names omp pass accounts, and both parsers have release tests.
#
# Behavior that could reach a Kabmo surface, checked and needing no code:
#   - WAV/MP3 attachments are a TUI/clipboard path for GPT-6.3 Astra; RPC's
#     `prompt`/`abort_and_prompt` still carry `images` only, and Kabmo reads no
#     audio prompt blocks.
#   - `/fast` and `/ultrafast` on stencil models now follow the model's
#     advertised `serviceTiers`; Kabmo forwards the toggle and renders the
#     `set_fast_mode` answer unchanged.
#   - Stencil web search bills Parallel searches through Stencil's key; the
#     search result text Kabmo renders is unchanged.
#   - Spotlight `:raw` keeps text verbatim; the modeled settings row is offered
#     and the tool output stays text.
#   - Session freezes during large `commit.draft()` rewrites, malformed-edit
#     header errors, Spotlight seen-file fixes and edit auto-repair are inside
#     omp's own tools.
#   - Chrome for Testing tracks Chrome Stable; browser relay tabs keep site
#     icons; model catalog copies are reused between sessions; and the
#     worker-thread delta channel is omp's internal session mirror, not the RPC
#     wire Kabmo speaks.
#
# Not adopted, deliberately: Wrapped card GIF export, Tern/Spotlight UI and
# host-side, omp-TUI or model-facing repairs.
#
# 19.8.3 (2026-12-19), carrying 19.8.1 and 19.8.2: the schema's `source` line
# moves 709 -> 713 settings and the panel 536 -> 540 entries. Four panel rows
# arrive: `live.provider` (enum auto/codex/stencil, default auto, providers /
# Services), `mcp.namespaceThreshold` (number, default 12, tools / Discovery &
# MCP), `steeringTarget` (enum steer/aside, default steer, interaction / Input)
# and `tools.textToolCalls` (boolean, default true, context / Experimental).
# `providers.stencilDeltaTunnel` is renamed to `providers.deltaTunnel` and its
# value carries over. `spotlight.model`, `compaction.spotlightTargetTokens`,
# `compaction.methodOrder` and `compaction.idleMethodOrder` now carry the
# `spotlightEnabled` condition (upstream gates them on
# `spotlight.experiment.enabled`, default off), and option-level conditions are
# generated and filtered by the panel. `omp config list --json` answers 713 keys.
#
# `rpc-wire.schema.json` keeps 78 commands and grows 316 -> 319 definitions:
# `AdvisorInfo`, `AdvisorModel`, `AdvisorStatus`, `planFilePath` on
# `SelectUiRequest`, `local` on `HandoffParams` (and the `handoff` command doc
# naming the model-free brief), the additive `get_state` fields `advisorEnabled`,
# `advisors`, `dictationAvailable`, `extendedContextEnabled`, `computerActive`,
# `fastModeSupported` and `planModeEnabled`, and the `BtwParams.inject` default
# doc. `builtin-names.ts`, `model-roles.ts` and the slash registry's names are
# unchanged; `/plan` gains a text-mode `handle` with `on` / `off` / `<task>`
# syntax, so the RPC prompt path rewrites typed `/plan` prompts (including
# `abort_and_prompt`) to `/kabmo-mode plan …` before omp's RpcPlanController can
# bypass Kabmo's plan review. The extension alias follows the same grammar and
# starts the first planning turn through omp's tracked `sendUserMessage`.
#
# Provider vocabulary: `subq` joins `VENDOR_PROVIDER_IDS`, `subq-systemone`
# joins `PROVIDER_APIS` / `PROVIDER_API_LABELS` and the `models.yml` validator
# (both read one exact ApiSchema table); `factory-droid` was removed upstream
# and never had a Kabmo row. The `mcp.json` server-name grammar now accepts
# colons and single internal spaces up to 100 characters (omp 19.8.1), mirrored
# by `isValidServerName` in the config writer.
#
# Behavior that reaches a Kabmo surface, adopted here:
#   - omp 19.8.3 plan approvals are approval-flagged `select` frames naming
#     `planFilePath`; `isPlanApprovalFrame` separates them from tool gates, the
#     dialog renders the plan title/path without the free-text field or
#     "approve all for this session", and neither session approve-all nor the
#     ask-card routing claims them.
#   - omp 19.8.2 namespaced MCP servers above `mcp.namespaceThreshold` expose a
#     single `mcp-<server>` bash command whose dispatch names the member
#     `mcp__…` tool; the tool-command renderer detects the namespace word and
#     keeps the MCP panel instead of a terminal.
#   - omp 19.8.3 accepts a JSON-encoded operation inside the todo tool's `op`
#     argument (up to three layers); the card parser unwraps it so badges and
#     the `list` fallback match what the tool ran.
#
# Checked and needing no code: model and thinking changes apply on the next
# message; Spotlight compaction/find/omp spot only run when the experiment is
# on; `/fast` / `set_fast_mode` report `fastModeSupported` and the composer
# forwards the toggle unchanged; `handoff`'s `local` option is not exposed by
# Kabmo's context action; `btw` read-only tools are not adopted because Kabmo's
# side child runs `--no-tools` deliberately; `/btw` inject defaulting, the
# `omp-tool-view` bundle, `/login subq`, `/todo done|drop` with no argument,
# background-task labels, the browser relay and model-picker price labels are
# host/TUI/model-facing changes. `/plan` in `tui-only.ts` stays unguarded because
# Kabmo owns the command and rewrites it before omp sees it.
#
# Not adopted, deliberately: `/btw` read-only tools in Kabmo's side child,
# `handoff`'s model-free `local` mode, `<omp-tool-view>`, the Tern/Spotlight UI
# and other host-side, omp-TUI or model-facing repairs.
#
# 19.8.4 (2026-12-19): the schema's `source` line moves 713 -> 714 settings and
# the panel 540 -> 541 entries. `paste.autoFileThreshold` joins interaction /
# Input as a number, default 2000, options 0 / 500 / 1000 / 2000 / 5000
# ("Never" through "5000 lines"): pastes longer than this skip the large-paste
# menu and save straight to a `local://` file, and 0 disables auto-saving.
# `paste.largeMenuThreshold`'s description now points at it. Measured on 19.8.4:
# `omp config list --json` answers 714 keys.
#
# `rpc-wire.schema.json` is BYTE-IDENTICAL to 19.8.3 (78 commands, 319
# definitions), as are `builtin-names.ts` and `model-roles.ts`. The slash
# registry loses the TUI-only `/wrapped` entry: omp Wrapped (`/wrapped`,
# `omp wrapped` and its yearly startup offer) is removed. `tui-only.ts` drops
# the guard row and its test; no Kabmo surface used Wrapped.
#
# Checked and needing no code: the new paste threshold is a TUI composer
# feature whose settings row is exposed through the regenerated schema;
# `edit`'s stray-blank-line fix and `bash`/`eval`'s duplicate-file fix live
# inside omp's own tools (the wire frames Kabmo renders are unchanged); Tern's
# sharper read gallery is the TUI lightbox; `omp wrapped` is a CLI command, not
# an RPC surface.
#
# Not adopted, deliberately: omp Wrapped (removed upstream), Tern's read-gallery
# lightbox, and TUI-only large-paste controls.
#
# 19.8.5–19.8.6 (2026-12-20): the schema's `source` line moves 714 -> 717
# settings and the panel 541 -> 544 entries. Three panel rows arrive:
# `display.requestStatusDelaySeconds` (number, appearance / Display, default
# 60, options 20 / 30 / 60 / 120 / 300), `live.idleStopMinutes` (number,
# providers / Services, default 10, options 0 / 2 / 5 / 10 / 15 / 30 / 60)
# and `task.promptCacheFanout` (boolean, tasks / Subagents, default false).
# Measured on 19.8.6: `omp config list --json` answers 717 keys.
#
# `rpc-wire.schema.json` is BYTE-IDENTICAL to 19.8.4 (78 commands, 319
# definitions), as are `builtin-names.ts`, `model-roles.ts`, the slash
# registry and the provider/auth rule set.
#
# Behavior that reaches a Kabmo surface, adopted here:
#   - omp 19.8.5 added `options.modeSwitch` to `AgentSession.setActiveToolsByName`:
#     a mode switch forces a head fold even while the prompt cache is warm, so
#     the `goal` tool is declared on the next request mid-conversation. Kabmo's
#     `/kabmo-mode goal create` spoke only the extension API's `setActiveTools`,
#     which drops the option; `ensureGoalTool` now calls the session method with
#     `{ modeSwitch: true }` when present and keeps `api.setActiveTools` as the
#     fallback for a build that lacks it. Plan mode is already folded by omp's
#     own `setPlanModeState`.
#
# Checked and needing no code: 19.8.6's image eviction memory and 19.8.5's
# snapcompact sent-form memory live in omp's provider transform; subagent
# thinking capped at the parent's effort is omp's task executor; the stalled
# request line (display.requestStatusDelaySeconds) is the TUI transcript (Kabmo
# draws its own run state); `/live` idle stop is TUI-only here (the settings
# row is exposed); `modelOverrides` `*` wildcard keys are read by omp's model
# registry (Kabmo writes exact ids and narrows its readers); OTEL Judgment
# attributes are env-driven; SQLite bigint reads, browser attach exact match,
# LSP rename document opening, Tern ask links/plan-review scroll, streaming
# output multi-byte edges and the `!`/`$` command tail fix for `/restart` are
# host-side, TUI or model-facing.
#
# 19.8.7–19.8.9 (2026-12-22): the schema's `source` line moves 717 -> 721
# settings and the panel 544 -> 548 entries. Four panel rows arrive:
# `tools.agentCursorStyle` (enum raster/umbra, default raster, tools / Computer),
# `task.capEffortAtParent` (boolean, default true, tasks / Subagents),
# `live.model` (enum openai/gpt-live-1.1 | xai/grok-voice-3.0, default
# openai/gpt-live-1.1, providers / Services) and `thinkingTitles` (boolean,
# default false, model / Thinking). `modelRoleStorage` gains `session` and its
# descriptions move; `images.evictionStep` is relabelled "Image and Audio
# Eviction Step" and its description now covers decoded audio; `live.voice`'s
# description names Grok Voice. Measured on 19.8.9: `omp config list --json`
# answers 721 keys.
#
# `rpc-wire.schema.json` keeps 78 commands and grows 319 -> 327 definitions,
# every one ADDITIVE: `LoopIterationsLimit`, `LoopDurationLimit`, `LoopLimit`,
# `LoopCondition`, `LoopState`, `TodoUpdatedEvent`, `DictationLevelsEvent` and
# `LoopUpdatedEvent`; `get_state` gains `loop`, `RpcAgentEvent` gains
# `todo_updated`, `RpcNotification` gains `dictation_levels` and `loop_updated`.
# `builtin-names.ts`, `model-roles.ts`, the slash registry's names and the
# provider/auth rule set keep their previous names; `/plan`, `/goal`,
# `/guided-goal` and `/loop` gain `hostFeature` (`plan` / `goal` / `loop`) and
# `/goal`, `/guided-goal`, `/loop` gain text-mode `handle`s.
#
# Behavior that reaches a Kabmo surface, adopted here:
#   - omp 19.8.7's text-mode `/goal` would reach its RpcGoalController before
#     the extension's goal alias; the RPC dispatcher now rewrites typed `/goal`
#     (prompt and abort_and_prompt) onto `/kabmo-mode goal …`, keeping Kabmo's
#     goal loop, continuation record and plan/goal exclusion.
#   - `/guided-goal` and `/loop` now have text-mode handles, so they leave the
#     TUI-only guard and are forwarded to omp's own RPC controllers.
#   - `todo_updated` (a commit outside the `todo` tool result path: `/todo`,
#     `set_todos`, an eval cell or Cursor sync) raises `session-data-dirty` in
#     the server frame fold so the Todo panel topic republishes; the client
#     lists it, plus `loop_updated` and `dictation_levels`, as explicit no-ops
#     (loop has no Kabmo UI; Kabmo's dictation never drives omp's microphone
#     meter). `get_state.loop` is ignored.
#   - 19.8.8 omits `off` from the thinking selector for a model whose
#     `requiresEffort` is true without `suppressWhenOff`: the shared model
#     ladder helper (`thinkingLevelsForCapabilities`) mirrors it for `/api/models`
#     and live meta, and the composer maps an inherited `off` to the lowest
#     offered effort.
#   - 19.8.7 adds `sarvam` and 19.8.9 adds `neuralwatt` as shipped model
#     providers, so both join `VENDOR_PROVIDER_IDS`; neuralwatt's usage adapter
#     adds the `kwh` unit to omp's `UsageUnit`, mirrored in Kabmo's usage
#     contract, parser and formatter.
#
# Checked and needing no code: the `/usage` debt wording is CLI prose (Kabmo
# reads `omp usage --json`); `write`'s reformat/drift note is prose with the
# same `WriteToolDetails`; `after_provider_response`'s signing credential id is
# extension API; `encryptedReasoningTrace` is an unknown `compat` key Kabmo
# ignores; `modelRoleStorage: session` is omp's own `/models` role storage
# (Kabmo writes config.yml through its own role writer); `generate_image`'s
# Stencil fallback, thinking titles, Grok Voice live calls, ACP custom-message
# replay and `todo_updated` plan updates, model-instructions files, shared MCP
# processes, Spotlight/eval/LSP/shell fixes and the host/TUI repairs are
# host-side or model-facing.
#
# Not adopted, deliberately: `/loop` as a Kabmo control, omp's RpcGoalController
# for typed `/goal`, `thinkingTitles` display, Grok Voice selection beyond the
# settings row, and the computer-use cursor style beyond its settings row.
#
# 19.8.10 (2026-12-22): the schema keeps 721 settings / 548 panel entries; the
# only generated change is `providers.fireworksTier`'s description (it now
# covers Fireworks Nexus and names Fast/Ultrafast/Flex/router exclusions).
# `rpc-wire.schema.json` is byte-identical (78 commands, 327 definitions).
# `models-config-schema-bundle.ts` adds `ollama-systemone` to `ApiSchema`
# (Ollama's judge wire), mirrored in `OmpProviderApi` and `PROVIDER_APIS`.
# `fireworks-nexus` joins the shipped provider ids, folding to the Fireworks
# glyph. omp 19.8.10's `omp usage reset` names each saved reset's id and
# accepts `<provider>/<credential id>:<credit id>`; an account whose resets
# clear different limits now REFUSES a bare target, so Kabmo's Saved Resets
# section offers per-credit Spend actions with that exact target, and the
# parser aligns the credit fields with omp's schema (ISO grantedAt/expiresAt,
# blocking string[], usedFractions record, ISO soonestExpiry -> epoch ms).
# `omp usage` now exits 1 when the auth broker fails; Kabmo already treats a
# non-JSON/non-zero usage probe as an empty snapshot (the panel keeps local
# burn), so no code change there. Also checked and not adopted: the `advisor`
# role's own model chain (Kabmo renders omp's role resolution), Fireworks
# Nexus `modelRouter`/service-tier wire behavior, Ollama judge discovery,
# `/usage reset` picker/CLI prose, `--resume-prefix`, Tern aside/btw/Tab
# changes, ACP terminal display cards (Kabmo advertises no terminal/_meta
# capability, so omp sends plain text), ACP remote-filesystem probe, and the
# compaction/spotlight/eval/web-search/PPTX fixes.
#
# 19.8.11–19.8.15 (2026-12-23→2026-12-27): the schema's `source` line moves
# 721 -> 728 settings and the panel 548 -> 549 entries. One panel row arrives:
# `btw.ternActions` (boolean, interaction / Input, default true: Tern-only
# `/btw` and aside opening actions). Changed rows: `btw.inject` default
# false -> true and its description now names actionable requests;
# `tools.textToolCalls` default true -> false, relabelled "Dangerously Enable
# In-Band Text Tool Calls", gated on `textToolCallsNotProject` (always visible
# in Kabmo: the user layer is the only layer `omp config set` writes) and its
# description names `/text-tools`; `compaction.methodOrder`'s default now puts
# `handoff` before `snapcompact`; `steeringTarget`'s description adds the
# double-Enter steer and the image-question/worktree-copy rows are refreshed.
# Measured on 19.8.15: `omp config list --json` answers 728 keys.
#
# The `auth.unpausedProviders` OPTIONS are evaluated against the clock:
# `providerDisabledReason()` compares each provider's `disabledFrom` with
# `Date.now()` at import. `inception` (shut down after 2026-12-28) therefore
# appears only from 2026-12-29, which is why a schema generated on 2026-12-28
# failed the gate the next day. `scripts/omp-schema.mjs` now pins `Date.now`
# past every scheduled disable so the committed artifact no longer depends on
# the day it was generated.
#
# `rpc-wire.schema.json` is BYTE-IDENTICAL to 19.8.10 (78 commands, 327
# definitions), as are `builtin-names.ts`, `model-roles.ts`, the shipped
# provider ids (78) and the TUI-only slash-command set (45 names). `ApiSchema`
# is unchanged; `models-config-schema-bundle.ts` adds `sideTurnCache?` to
# provider and model entries (a per-model models.yml field Kabmo does not edit
# and preserves on its own writes). The builtin slash registry gains `dose`
# (19.8.13) and `text-tools` (19.8.12), both with a text-mode `handle`, so the
# TUI-only guard needs no row and typed `/dose`, `/text-tools` and
# `/extended-context` forward to omp.
#
# Behavior that reaches a Kabmo surface, adopted here:
#   - omp 19.8.12 refuses tool calls a model writes as plain text by default
#     and asks once per session through `ctx.ui.select`, whose title is the
#     whole prompt (model, attempted calls, risk). Over RPC that is a `select`
#     frame; `isTextToolCallConsentFrame` classifies it, the dialog body renders
#     the full prompt instead of one truncated header line, the free-text
#     "Other" field is hidden (any non-enable answer refuses), and ask-frame
#     routing keeps it in the modal so an open ask's "last spoke" fallback
#     cannot claim it.
#
# Checked and needing no code: `/text-tools` writes `tools.textToolCallModels`
# (a record with no `ui` row upstream); the 19.8.13 changed-default notice runs
# only in the setup wizard (`defaultChangesAllowed`, TTY-only, not RPC) and
# `steeringTarget` stays default `steer` while Kabmo sends its own
# `streamingBehavior` / `steer` commands; 19.8.15's audio/video `read` results
# add `audio`/`video` content blocks that omp's own transcript card does not
# render either (top-level image blocks only), so the card shows the text note
# as before; `--untrusted-project`, `read recording:transcript`, `web_search`
# local:// excerpt links, the tool-loop guard, `/reload` extension refresh,
# session-scoped `/extended-context`, `/btw` aside search, the usage
# reset/`omp usage --json` schemas, Cursor weekly pools and Devin ACU/usage
# fields are CLI, host-side, model-facing or parsed generically.
#
# Not adopted, deliberately: audio/video attachment input in the composer,
# `/dose` as a Kabmo control, Tern aside actions and the TUI setup/default
# change prompts.
#
# 19.9.0 (2026-12-29), carrying 19.8.16: the schema's `source` line moves
# 728 -> 731 settings and the panel 549 -> 552 entries. Three rows arrive
# (`compaction.snapcompactReminder`, `features.yieldToAsk`, `media.enabled`),
# two are RETIRED and replaced by the third (`generate_image.enabled` and
# `speechgen.enabled` -> `media.enabled`, default true: the `generate_image`
# and `tts` tools are gone upstream and their jobs are eval `media.*`
# actions), and two config-only rows arrive (`dev.perfPush.endpoint`,
# `dev.perfPush.token`, a credential). Changed rows: `paste.autoFileThreshold`
# is relabelled "Prefer File for Large Pastes" (the large-paste menu now
# lists "Attach as local file" first instead of writing the file without
# confirmation); `paste.largeMenuThreshold`, `task.capEffortAtParent`,
# `task.maxEffort`, `terminal.programStatus`, `tui.titleState` and
# `tts.localSpeed` (now names `media.speech.speak`) are description refreshes.
# Measured on 19.9.0: `omp config list --json` answers 731 keys, and every
# one of the 552 panel keys is among them (179 keys are config-only).
#
# `rpc-wire.schema.json` moves for the first time since 19.8.10: 78 -> 79
# commands and 327 -> 332 definitions. Added: `get_context_breakdown` (token
# usage by the categories of the `/context` panel), `SessionState.modelPresets`
# (omp's own `modelPresets.<name>` presets and the active one) and
# `SessionState.compactionBoundaries`, the same field on
# `SubagentProgressPayload`/`SubagentSnapshot`, and `Usage.cacheReadMissing`
# (the provider omitted the cache-read count; zero is not an observed miss).
# Every change is an ADDITION, so `get_state` readers keep their shape.
# `model-roles.ts`, `models-config-schema-bundle.ts` and the TUI-only
# slash-command set (45 names, matching `tui-only.ts` row for row) are
# unchanged; the shipped provider ids grow 92 -> 95 (`stepfun-cn`,
# `stepfun-plan`, `stepfun-plan-cn`, from 19.8.16).
#
# Behavior that reaches a Kabmo surface, adopted here:
#   - The context popover draws omp's per-category breakdown (`BreakdownSection`)
#     and the compaction position for a session with a LIVE child. Both are
#     observer-only reads through `POST /api/agent/:id` (`OBSERVER_ONLY_COMMANDS`
#     refuses them with 409 rather than booting a child), fetched when the
#     popover opens (`useContextBreakdown`); a 409 draws nothing, any other
#     refusal prints omp's sentence.
#   - `usage.cacheReadMissing` (set by the Codex Responses provider when the
#     response omits `cached_tokens`) reaches the transcript inside the
#     assistant message. `computeRealSessionTelemetry` folds it into
#     `totals.cacheReadUnmeasured`, and `TokenTotals` prints the cache row as
#     `≥ N (partly unmeasured)` instead of a `0` that reads as a cold session.
#
# Checked and needing no code: Kabmo names neither retired key and reads no
# `media`/`image` tool; its voice panel edits `tts.*` (omp's speech SETTINGS,
# untouched) and is unrelated to the retired `tts` TOOL. `modelPresets` on
# `get_state` is omp's config.yml-driven preset state, which Kabmo does not
# own (its presets are its own table, see `model_role_presets`), so the field
# is read by nothing here. The perf digest, `yieldToAsk`, the snapcompact
# recovery archive, the OSC 7501 program status and the Stencil Gemini 4
# output raise are TUI, CLI, host-side or model-facing.
#
# Not adopted, deliberately: `modelPresets` from `get_state`.
#
# 19.9.1 (2026-12-30): the settings schema is UNCHANGED — the pinned generator
# still reports 731 settings / 552 panel entries with the same source, so
# `omp-schema.json` needs no regeneration; `rpc-wire.schema.json` is byte-
# identical too (79 commands, 332 definitions), and `builtin-names.ts` /
# `model-roles.ts` / the shipped provider ids (95) are unchanged. `models.yml`
# gains one additive compat key (`supportsObfuscationOptOut`) and the catalog
# adds Fast-mode pricing multipliers for five Anthropic models — both are omp's
# own config/usage math, and Kabmo mirrors no compat key or multiplier (omp's
# `usage.cost` is the number Kabmo reads).
#
# Behavior that reaches a Kabmo surface, adopted here:
#   - ACP `session/set_title` (`sessionCapabilities.title`): surfaced as
#     `titleSession` on `HarnessCapabilities` (and the harness card's Rename
#     row), the `session/set_title` verb / `AcpProcess.setSessionTitle`, and an
#     ACP `set_session_name` command. `POST /api/sessions/:id/rename` forwards
#     a live ACP chat's rename to its agent instead of answering 404 for the
#     missing JSONL, and a recorded ACP chat with no file writes
#     `harness_sessions.title` (the row the sidebar draws). The client reports
#     a rename refusal instead of dropping it.
#   - Automatic session titles and live `session_info_update` title changes
#     arrive over ACP; Kabmo already adopts them through `noteAgentTitle`, so a
#     moved or auto-named chat now arrives named. A cleared (`null`) title is
#     ignored so a row never blanks.
#
# Checked and needing no code: ACP thread identity (`threadId` header and the
# agent's one-entry-per-thread `session/list`) — Kabmo resumes and renames an
# ACP chat by the thread handle it recorded, and its JSONL scan behaves as
# before. The rest of 19.9.1 (served-tier cost accounting, the auth broker's
# `adoptCredential`, gateway session memory, tool/UI fixes) is provider-, host-
# or TUI-side.

# 19.9.2 (2027-01-01): the settings schema is UNCHANGED — the pinned generator
# still reports 731 settings / 552 panel entries with the same source, so
# `omp-schema.json` needs no regeneration. `rpc-wire.schema.json` moves 79 -> 84
# commands and 332 -> 350 definitions: added `set_paused`,
# `set_sleep_prevention`, `get_forge_items`, `get_local_files` and
# `resolve_local_file`; `get_entries` gains `before`/`limit` (and its result
# `hasMore`/`truncated`); `SessionState` gains `paused`, `sleepPrevention` and
# `advisors[].reviewing`; `ImageContent` gains `original`; the event union gains
# `paused_changed` and `advisor_reviewing_changed`. `builtin-names.ts`,
# `model-roles.ts`, the shipped provider ids (95) and the models catalog are
# unchanged. The slash registry moves `/tan` and `/plan-review` from `handleTui`
# to text-mode `handle` with `hostFeature` `runTanCommand` / `reviewPlan`,
# leaving 43 TUI-only names.
#
# Behavior that reaches a Kabmo surface, adopted here:
#   - Pause/resume (`set_paused`): the dispatcher answers the new RPC verb, the
#     wrapper mirrors `paused` from `get_state` and `paused_changed` so a busy
#     reattach snapshot carries it, and the composer shows Pause/Resume beside
#     Stop while an omp run is in flight or paused. The docked indicator reads
#     "Paused" while the gate holds, and a `paused_changed` frame from another
#     tab updates the same state.
#   - `/tan` now has an RPC handler (`runTanCommand`), so it leaves the TUI-only
#     guard and is forwarded to omp's background-agent controller. `/plan-review`
#     also leaves the guard, but the RPC dispatcher rewrites it to
#     `/kabmo-mode plan review`: omp's own handler requires plan mode entered by
#     its `RpcPlanController`, while Kabmo owns plan mode through
#     `extensions/kabmo-modes`. The extension's `review` action re-announces a
#     parked proposal or opens the newest `local://<slug>-plan.md` on Kabmo's
#     review panel.
#   - Tool images (`read` and `eval`) now carry `ImageContent.original`, the
#     full-quality blob ref behind a shrunk or re-encoded `data`. The tool-image
#     extractor prefers it, keeping the inline shrunk copy as an on-error
#     fallback so a pruned original blob still paints the picture.
#
# Checked and needing no code: `set_sleep_prevention` / `get_state.sleepPrevention`
# (Kabmo's Settings panel already exposes `power.sleepPrevention` from omp's
# schema; the runtime override is a host knob with no Kabmo surface);
# `advisors[].reviewing` and `advisor_reviewing_changed` (Kabmo renders no
# advisor roster); `get_forge_items` (Kabmo's git-forge plugin owns forge reads
# and writes across GitHub/GitLab/Gitea/Bitbucket; omp's `gh`/`glab` subset
# would duplicate it); `get_local_files` / `resolve_local_file` (Kabmo reads the
# session's `local/` root directly for artifacts and plans); `get_entries`
# paging (Kabmo reads sessions through its own JSONL pager); the extension
# `tool_call_final.approvalId` (Kabmo's extension does not subscribe to that
# hook). ACP's own `/loop`, `/goal` and `/guided-goal` precedence fix, and RPC's
# `/reload` / disconnect-during-project-move exits, are host-side.
#
# Not adopted, deliberately: `set_sleep_prevention` as a session control,
# `get_forge_items`, `get_local_files` / `resolve_local_file`, `get_entries`
# paging and the advisor reviewing indicator.
#
OMP_VERSION="${OMP_VERSION:-19.9.2}"
PACKAGE="@oh-my-pi/pi-coding-agent"
WANTED="omp/${OMP_VERSION}"

if command -v omp >/dev/null 2>&1 && [ "$(omp --version 2>/dev/null | awk '{print $1}')" = "$WANTED" ]; then
  echo "omp ${OMP_VERSION} already installed"
  exit 0
fi

status=1
for attempt in 1 2 3; do
  echo "Installing ${PACKAGE}@${OMP_VERSION} (attempt ${attempt}/3)"
  if bun add -g "${PACKAGE}@${OMP_VERSION}"; then
    status=0
    break
  fi
  status=$?
  if [ "$attempt" -lt 3 ]; then sleep "$((attempt * 5))"; fi
done

if [ "$status" -ne 0 ]; then
  echo "::error::could not install ${PACKAGE}@${OMP_VERSION} after 3 attempts" >&2
  exit 1
fi

installed="$(omp --version 2>/dev/null | awk '{print $1}')"
if [ "$installed" != "$WANTED" ]; then
  echo "::error::installed omp is ${installed:-unknown}, expected ${WANTED}" >&2
  exit 1
fi

echo "omp ${OMP_VERSION} ready"
