/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which coding-agent harness runs a session.
 *
 * This is a SPAWN-time property, not a per-row cosmetic: it decides which
 * transport carries the frames, which capabilities exist (todos, usage,
 * subagents), and which launch command is spawned. That is why it is an ID in
 * the shared graph rather than a display string — the sidebar badge, the
 * capability gate and the server driver all read the same value.
 *
 * `omp-rpc` and `omp-acp` are two entries for the SAME product: omp over its
 * native RPC mode (the existing path, only one with todos/subagents/host tools)
 * and omp over Agent Client Protocol (the adapter every other harness uses).
 * A user picking between them is picking a surface, not a different agent, so
 * they share a glyph and are told apart by name.
 *
 * There is ONE `opencode` entry. The `opencode2` preview used to be a separate
 * binary with its own beta line; it is now a 47-byte shim that `exec`s
 * `opencode` — measured on this machine: both report `v2.2.5`, and the shim's
 * own body is `exec "$(dirname "$0")/opencode" "$@"`. A second catalog entry for
 * the same binary would offer two tabs that run one program.
 */
export type BuiltinHarnessId =
  | 'omp-rpc'
  | 'omp-acp'
  | 'claude'
  | 'codex'
  | 'opencode'
  /** Command Code's own agent (`cmd acp`). */
  | 'command-code'
  | 'dsh'
  /** Google's agent over its own ACP server (`agy acp`). Replaced `gemini`:
   *  Gemini CLI is deprecated in favour of Antigravity CLI, and the two are the
   *  same product line's successor/ancestor, not two agents worth listing. */
  | 'antigravity'
  | 'minimax'
  | 'pi'
  | 'qwen'
  | 'kimi'
  | 'cursor'
  /** Z.ai's own agent, over the community ACP bridge that drives its headless
   *  `zcode app-server`. The CLI ships no native ACP server (measured against
   *  the 3.17.x source: no `acp` subcommand), so the launch line names that
   *  bridge and the bridge finds the CLI by itself. */
  | 'zcode'
  /** The Rust agent from jcode.sh. Its own ACP adapter (`jcode acp`) is backed
   *  by the Jcode daemon. */
  | 'jcode'
  /** xAI's Grok Build CLI, over its own ACP server (`grok agent stdio`). */
  | 'grok'
  /** Nous Research's Hermes Agent, over the ACP adapter it ships in-tree
   *  (`hermes acp`). The stock install exposes only the messages gateway and
   *  the TUI; the ACP surface arrives with its `acp` extra. */
  | 'hermes'
  /** Oh My OpenAgent's standalone `omo` command, over the `pi-acp` bridge.
   *  OmO Native is a senpi (pi fork) engine, so the adapter's `--mode rpc`
   *  surface applies; the CLI ships no ACP server of its own (measured against
   *  5.1.x: no `acp` subcommand). */
  | 'omo';

/**
 * A harness id: one this build ships, or one the user added.
 *
 * The union stays for the built-ins so a typo in a table is still a compile
 * error, while `(string & {})` lets a runtime id through without widening every
 * call site to `string` (which would lose the autocomplete that makes the
 * built-in list discoverable). Tables that must be COMPLETE are keyed by
 * `BuiltinHarnessId`; tables that may be partial use `HarnessId`.
 */
export type HarnessId = BuiltinHarnessId | (string & {});

/** Every harness this build ships. Custom ids are added at runtime. */
export const HARNESS_IDS: readonly BuiltinHarnessId[] = [
  'omp-rpc',
  'omp-acp',
  'claude',
  'codex',
  'opencode',
  'command-code',
  'dsh',
  'antigravity',
  'minimax',
  'pi',
  'qwen',
  'kimi',
  'cursor',
  'zcode',
  'jcode',
  'grok',
  'hermes',
  'omo',
];

export interface HarnessDescriptor {
  id: HarnessId;
  /** Name a human reads (`omp`, `deepseek-harness`). */
  label: string;
  /** One letter, for a row that has no room for a glyph (the sidebar's badge
   *  fallback and the tab strip). Never a substitute for the icon. */
  initial: string;
  transport: 'rpc' | 'acp';
  /**
   * Icon key in the client's harness-glyph table. Data rather than an imported
   * component because this module is imported by the server too (it builds the
   * sidebar payload), and `lucide-preact` belongs to the browser bundle.
   */
  glyph: HarnessGlyph;
  /**
   * True for a transport Kabmo itself provides, which is therefore not a
   * choice. `omp` over RPC is the default every discovered session already
   * runs on: it cannot be installed, cannot be probed (there is no agent to
   * spawn), and listing it under Settings → Harnesses offered a card whose
   * "Check status" could only answer "no launch command is configured".
   *
   * It stays in the CATALOG because a session row must still say which
   * transport ran it, and it stays in the composer's tab strip because that
   * strip names the list on screen — the default included.
   */
  builtIn?: true;
  /**
   * Whether the agent asks the CLIENT before running a tool
   * (`session/request_permission`). Absent means yes — the ACP baseline and
   * every adapter measured here except three.
   *
   * `false` is a MEASURED absence, and the composer then offers no Access
   * Control at all: its three tiers exist only to answer those requests, so a
   * chip over an agent that never raises one would be a control whose every
   * position changes nothing (and whose copy promises a gate the transport
   * cannot raise). Measured on this machine, 2026-12-03:
   *
   *  - `jcode` 0.99.1 — `src/cli/acp.rs` (1990 lines) contains no
   *    `permission` token; the adapter reports tool calls only after they ran.
   *  - `pi` / `omo` — `pi-acp` 0.0.34 calls `requestPermission` ONLY for pi's
   *    own extension dialogs (`handleExtensionSelect`/`handleExtensionConfirm`);
   *    its README states tool execution is never gated through ACP.
   */
  approvals?: false;
}

/**
 * The brand mark a harness draws, as a key into the client's glyph table.
 *
 * The harness's OWN logo, not a generic icon: a session row, a tab and a model
 * row all identify which agent produced the work, and a lucide shape for
 * "claude" is a guess where the vendor publishes a mark. Kept as a string union
 * so a typo is a build error instead of a silently blank icon.
 */
export type HarnessGlyph =
  | 'omp'
  | 'claudecode'
  | 'codex'
  | 'commandcode'
  | 'opencode'
  | 'deepseek'
  | 'pi'
  | 'kimi'
  | 'minimax'
  | 'qwen'
  | 'cursor'
  | 'antigravity'
  | 'zcode'
  | 'jcode'
  | 'grok'
  | 'hermes'
  | 'omo'
  /** A user-added ACP harness: no vendor mark, drawn as its initial. */
  | 'custom';

/**
 * The catalog. Order is the tab/legend order: omp's two surfaces first because
 * they are the default, then the adapters in the order the research measured.
 */
export const HARNESS_CATALOG: Readonly<Record<BuiltinHarnessId, HarnessDescriptor>> = {
  'omp-rpc': { id: 'omp-rpc', label: 'omp', initial: 'o', transport: 'rpc', glyph: 'omp', builtIn: true },
  'omp-acp': { id: 'omp-acp', label: 'omp (ACP)', initial: 'o', transport: 'acp', glyph: 'omp' },
  claude: { id: 'claude', label: 'claude', initial: 'A', transport: 'acp', glyph: 'claudecode' },
  codex: { id: 'codex', label: 'codex', initial: 'C', transport: 'acp', glyph: 'codex' },
  opencode: { id: 'opencode', label: 'opencode', initial: 'O', transport: 'acp', glyph: 'opencode' },
  // Command Code's own agent. `cmd` is the bin name npm installs (plus `cmdc`
  // on Windows and the long `command-code` / `commandcode` aliases).
  'command-code': { id: 'command-code', label: 'command-code', initial: 'C', transport: 'acp', glyph: 'commandcode' },
  dsh: { id: 'dsh', label: 'deepseek-harness', initial: 'D', transport: 'acp', glyph: 'deepseek' },
  antigravity: { id: 'antigravity', label: 'antigravity', initial: 'A', transport: 'acp', glyph: 'antigravity' },
  minimax: { id: 'minimax', label: 'minimax', initial: 'M', transport: 'acp', glyph: 'minimax' },
  // pi-acp raises `session/request_permission` only for pi's own extension
  // dialogs; tool execution is never gated through ACP (see `approvals`).
  pi: { id: 'pi', label: 'pi', initial: 'p', transport: 'acp', glyph: 'pi', approvals: false },
  qwen: { id: 'qwen', label: 'qwen', initial: 'Q', transport: 'acp', glyph: 'qwen' },
  kimi: { id: 'kimi', label: 'kimi', initial: 'K', transport: 'acp', glyph: 'kimi' },
  cursor: { id: 'cursor', label: 'cursor', initial: '⌖', transport: 'acp', glyph: 'cursor' },
  zcode: { id: 'zcode', label: 'zcode', initial: 'Z', transport: 'acp', glyph: 'zcode' },
  // `jcode acp` never sends `session/request_permission` (see `approvals`).
  jcode: { id: 'jcode', label: 'jcode', initial: 'J', transport: 'acp', glyph: 'jcode', approvals: false },
  grok: { id: 'grok', label: 'grok', initial: 'G', transport: 'acp', glyph: 'grok' },
  hermes: { id: 'hermes', label: 'hermes', initial: 'H', transport: 'acp', glyph: 'hermes' },
  // `pi-acp` backs omo too, with the same missing tool gate.
  omo: { id: 'omo', label: 'omo', initial: 'O', transport: 'acp', glyph: 'omo', approvals: false },
};

/**
 * The harness every omp-session-file row runs on.
 *
 * Kabmo's sidebar discovers sessions by scanning omp's own JSONL store, so a
 * discovered row is by definition an omp session — and the path that resumes it
 * is RPC. Named rather than inlined so the day a second scanner exists, the
 * default is changed in one place.
 */
export const DEFAULT_HARNESS_ID: HarnessId = 'omp-rpc';

/**
 * Descriptors for harnesses the user added, process-wide.
 *
 * The server fills this from `custom_harnesses` at boot and after every write;
 * the client fills it from the `/api/harness` payload. One overlay rather than a
 * second catalog keeps `harnessDescriptor` synchronous for the ~40 call sites
 * that only need a label or a transport.
 */
const customDescriptors = new Map<string, HarnessDescriptor>();

/** Replace the custom descriptors. Built-in ids are ignored: the static table wins. */
export function registerHarnessDescriptors(descriptors: readonly HarnessDescriptor[]): void {
  customDescriptors.clear();
  for (const descriptor of descriptors) {
    if ((HARNESS_CATALOG as Record<string, HarnessDescriptor | undefined>)[descriptor.id]) continue;
    customDescriptors.set(descriptor.id, descriptor);
  }
}

/** True for an id this build ships (not a user-added one). */
export function isBuiltinHarness(id: string | null | undefined): id is BuiltinHarnessId {
  return Boolean(id) && (HARNESS_IDS as readonly string[]).includes(id as string);
}

/** Every id this process knows: the built-ins, then the custom ones. */
export function harnessIds(): string[] {
  return [...HARNESS_IDS, ...customDescriptors.keys()];
}

/** The descriptor for an id, or undefined for a value this build does not know
 *  (a newer adapter's id arriving over the wire). */
export function harnessDescriptor(id: string | null | undefined): HarnessDescriptor | undefined {
  if (!id) return undefined;
  return (HARNESS_CATALOG as Record<string, HarnessDescriptor | undefined>)[id] ?? customDescriptors.get(id);
}

/**
 * Whether this harness can ASK the client before running a tool.
 *
 * The composer's Access Control is the answer policy for
 * `session/request_permission`, so an agent that never sends one gets no
 * control — see `HarnessDescriptor.approvals`. omp's own two transports gate
 * their tools themselves (`--approval-mode`, `tools.approvalMode`), so they
 * always answer `true` even though the descriptor says nothing.
 *
 * An unknown id answers `true`: a custom adapter that does gate its tools must
 * not lose the control because this build has not measured it.
 */
export function harnessRaisesApprovals(id: string | null | undefined): boolean {
  if (!id) return true;
  if (id === 'omp-rpc' || id === 'omp-acp') return true;
  return harnessDescriptor(id)?.approvals !== false;
}

/**
 * The names users type that are not catalog ids. `omp` is the default RPC
 * surface; `claude-code` is the vendor's name for the `claude` adapter.
 *
 * One table because TWO readers must agree: the delegation parser refuses an
 * unknown `@harness:` name, and the composer's model completion scopes the list
 * by the same resolved id. A second copy is how `@harness:omp:` could delegate
 * to omp while its model popup offered nothing.
 */
export const HARNESS_NAME_ALIASES: Readonly<Record<string, HarnessId>> = {
  omp: 'omp-rpc',
  'claude-code': 'claude',
};

/** Resolve an alias or a catalog id (case-insensitively), or null. */
export function harnessIdForName(name: string | null | undefined): HarnessId | null {
  if (!name) return null;
  const lower = name.toLowerCase();
  return HARNESS_NAME_ALIASES[lower] ?? (harnessDescriptor(lower) ? (lower as HarnessId) : null);
}

/**
 * The row's badge text: the label, with omp's two surfaces told apart.
 *
 * `omp` alone would make `omp-rpc` and `omp-acp` indistinguishable in a row
 * that shows only one glyph — they share the glyph by design, so the word is
 * what carries the difference.
 */
export function harnessBadgeLabel(id: string | null | undefined): string {
  return harnessDescriptor(id)?.label ?? 'unknown harness';
}
