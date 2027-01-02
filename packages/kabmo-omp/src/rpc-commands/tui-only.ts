/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Slash commands oh-my-pi implements only for its own TUI.
 *
 * omp's registry carries a `handle` (text/ACP mode) for many of its builtins
 * and `handleTui` alone for the rest. `executeAcpBuiltinSlashCommand`
 * requires `handle`, and `buildAvailableSlashCommands` skips entries without
 * one — which is why none of these names appear in the composer popup.
 *
 * The popup is not the whole surface: a name can still be typed, pasted from
 * the docs, or arrive through the follow-up queue. RPC forwards such a prompt
 * to `session.prompt()` verbatim, where the only slash handling left is file
 * commands and prompt templates — so `/hotkeys` reaches the MODEL as literal
 * text and it improvises a turn around it. Measured on omp 18.3.5: `/hotkeys`
 * started a run whose transcript opened with the raw string, the model read
 * `omp://slash-command-internals.md` and ran bash and grep to work out what it
 * meant. `/clear` cleared nothing, `/new` opened nothing, `/login` logged in
 * nothing. The TUI answers all of these instantly and locally.
 *
 * The table is data extracted from the installed omp's own registry, so a name
 * omp moves to text mode stops being guarded by deleting its row. It is
 * deliberately keyed on NAMES ONLY: the guard must not depend on the version of
 * the running child, because a Kabmo talking to an older omp would otherwise
 * refuse a command that build actually implements.
 *
 * `plan` and `goal` are absent because Kabmo owns them: the composer's mode
 * toggles send `/kabmo-mode …` to a Kabmo-owned extension inside the child,
 * which reaches the live `AgentSession` the TUI drives. omp 19.8.3 added a
 * text-mode `/plan` handle and 19.8.7 added one for `/goal`, but the RPC
 * dispatcher rewrites typed `/plan` and `/goal` to `/kabmo-mode` before omp
 * sees them, so omp's own controllers cannot bypass Kabmo's plan review or
 * goal continuation. The extension still registers both real command names as
 * aliases, so the docs' syntax works on paths without the rewrite.
 * `guided-goal` and `loop` moved to text mode in 19.8.7, and `tan` and
 * `plan-review` joined them in 19.9.2. `/plan-review` is rewritten by the RPC
 * dispatcher to `/kabmo-mode plan review`, because omp's RPC handler requires
 * plan mode entered by omp's own `RpcPlanController` while Kabmo owns plan mode
 * and the review surface through `extensions/kabmo-modes`.
 *
 * `btw` is listed because omp's entry is TUI-only — Kabmo's own `/btw`
 * is intercepted before this predicate is consulted (see `dispatchBtwCommand`),
 * so the two never conflict.
 */

/**
 * Commands Kabmo answers itself. They are in omp's TUI-only set (omp implements `/btw` with `handleTui`
 * only) but they are NOT unavailable here — the composer intercepts them before
 * any guard runs.
 *
 * Restated rather than derived because the catalog that defines them is the
 * composer's, and this module is imported by the SERVER too — deriving here
 * would mean loading the client command list on the frame path. The drift that
 * derivation prevented is now pinned by a test: `owned-commands.test.ts` asserts
 * this set equals `KABMO_COMMANDS`, so a name added to the catalog without a row
 * here fails the suite instead of being refused by the guard that protects it.
 */
export const KABMO_OWNED_SLASH_COMMANDS: Record<string, true> = {
  btw: true,
  plan: true,
  goal: true,
  tree: true,
  copy: true,
  open: true,
  hub: true,
  subagents: true,
  annotate: true,
};

/** Every TUI-only builtin name and alias, lowercased. */
export const TUI_ONLY_SLASH_COMMANDS: Record<string, true> = {
  settings: true,
  setup: true,
  providers: true,
  vibe: true,
  queue: true,
  collab: true,
  join: true,
  leave: true,
  copy: true,
  open: true,
  // `local` opens a `local://` file in `$EDITOR`, a `handleTui`-only entry.
  // Missing here, a typed `/local` reached the model as literal text — the
  // exact failure this table exists to prevent.
  local: true,
  hotkeys: true,
  extensions: true,
  status: true,
  agents: true,
  git: true,
  hub: true,
  // omp 18.14.0 added `subagents` as an ALIAS of the TUI-only `hub`. The guard
  // is keyed on names, so without this row the alias reached the model as
  // literal text — measured on 18.14.0: `/subagents` is absent from
  // `available_commands_update` and `handleTui` is its only handler.
  subagents: true,
  branch: true,
  rewind: true,
  fork: true,
  tree: true,
  login: true,
  logout: true,
  new: true,
  clear: true,
  delete: true,
  resume: true,
  btw: true,
  omfg: true,
  cleanse: true,
  debug: true,
  exit: true,
  restart: true,
  // omp 19.4.0 added `schedule` (`send a prompt later`), a `handleTui`-only
  // entry: without this row a typed `/schedule` reached the model as literal
  // text — the exact failure this table exists to prevent.
  schedule: true,
  // omp 19.4.2 added `secrets` (`list | add | rm` over the user secret store),
  // again `handleTui`-only, and it opens a hidden value prompt the RPC bridge
  // has no way to render.
  secrets: true,
  // omp 19.6.0 added `precise` (auto-continue when Jev detects cut corners),
  // `handleTui`-only because it toggles a live TUI session mode. Forwarded, a
  // typed `/precise` would reach the model as literal prose.
  precise: true,
  skills: true,
  live: true,
  record: true,
  // omp 19.9.2 exposes pause through the RPC `set_paused` command, which Kabmo
  // drives from its own Pause/Resume control; omp's `/pause` entry itself is
  // still `handleTui`-only, so a typed `/pause` would reach the model.
  pause: true,
  quit: true,
  q: true,
};

/** The command token of a draft, lowercased, or null when it is not a slash
 *  invocation. Mirrors omp's own parse: the name ends at the first space or
 *  colon, and the token must START the prompt (leading whitespace allowed) —
 *  a `/` inside prose is a path, not a command. */
export function slashCommandName(text: string): string | null {
  const trimmed = text.trimStart();
  if (!trimmed.startsWith('/')) return null;
  const rest = trimmed.slice(1);
  const end = rest.search(/[\s:]/);
  const name = end === -1 ? rest : rest.slice(0, end);
  return name ? name.toLowerCase() : null;
}

/**
 * Whether a draft invokes a command Kabmo cannot run, because omp only
 * implements it in its TUI. Such a prompt must be refused locally — forwarding
 * it makes the model answer a command it never received.
 *
 * A command Kabmo owns is excluded: `/btw` is TUI-only in omp, but the
 * Kabmo answers it with the side-question panel, so refusing it here would
 * break a working feature. The client intercepts those before consulting this
 * predicate; the exclusion is what keeps the SERVER-side guard (which sees only
 * the text, e.g. on a queued delivery) from refusing them too.
 */
export function isTuiOnlySlashCommand(text: string): boolean {
  const name = slashCommandName(text);
  if (name === null) return false;
  if (KABMO_OWNED_SLASH_COMMANDS[name] === true) return false;
  return TUI_ONLY_SLASH_COMMANDS[name] === true;
}

/**
 * The notice shown in place of a refused turn. Names the command and says where
 * it does work, because "not supported" alone leaves the user guessing whether
 * they mistyped it.
 */
export function tuiOnlyCommandNotice(text: string): string {
  const name = slashCommandName(text) ?? text.trim();
  return `\`/${name}\` is available in the omp terminal only — it has no effect over the RPC bridge, so it was not sent.`;
}
