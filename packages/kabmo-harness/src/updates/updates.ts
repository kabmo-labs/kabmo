/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * How each harness is installed and updated — the facts an "update" button needs.
 *
 * Three different mechanisms, and conflating them is how a button breaks an
 * install:
 *
 * | Mechanism | Meaning | Harness |
 * |---|---|---|
 * | `npm` | Published on npm; the newest version is a registry read, and the install is that package at that version | most |
 * | `self` | The CLI updates itself (`opencode upgrade`, `cmd update`). Kabmo must not install a package behind its back — the vendor owns the launcher, the binary location and the verification | opencode, command-code |
 * | `own` | Installed by a vendor installer (curl script, app bundle). Kabmo can REPORT a version but has no business replacing it | antigravity, cursor |
 *
 * The `npm` entry is the ONLY one whose `latest` Kabmo resolves, because it is the
 * only one where "latest on npm" is the version that install would move to. A
 * probe-reported version is what the AGENT says it is; a registry version is what
 * `npm i -g` would install. They answer different questions and both are shown.
 */

import type { HarnessId } from '@kabmo-labs/kabmo-harness/catalog';

export type HarnessUpdateKind = 'npm' | 'self' | 'own';

/**
 * Where a harness's newest version can be READ when the install itself is not
 * an npm package Kabmo installs (self/own), or when one project publishes two
 * major lines on different channels.
 *
 * `major` restricts a source to the installed major line: `opencode` 1.x and
 * 2.x are separate channels, and comparing a 1.x binary to the 2.x tag would
 * announce an upgrade `opencode upgrade` does not perform.
 */
export type HarnessLatestSource =
  | { kind: 'npm'; pkg: string; tag?: string; major?: number }
  | { kind: 'github'; repo: string; major?: number };

export interface HarnessUpdateFacts {
  kind: HarnessUpdateKind;
  /**
   * The CLI whose `--version` is the number a user recognises, when the agent the
   * probe reports is an ADAPTER for it.
   *
   * `claude --version` answers `2.1.318 (Claude Code)` while the ACP adapter
   * answers `0.101.0`. Reporting only the adapter beside a real install reads as
   * "why is my 2.x showing 0.100?", so both are shown and the CLI's own number is
   * the one compared against its own package.
   *
   * `pkg` is that package on npm, so the CLI's latest version is a registry read
   * of its own rather than the adapter's number borrowed for the job. Without it
   * the CLI line can only report what is installed.
   */
  cli?: { bin: string; name: string; pkg?: string };
  /** The npm package, for `npm`. */
  pkg?: string;
  /**
   * The command that updates it, for every kind.
   *
   * For `self` this is what Kabmo RUNS — the vendor's own updater, which is the
   * only correct path for a CLI that owns its launcher. For `own` it is shown and
   * refused, because a vendor installer is not Kabmo's to run.
   */
  command?: string;
  /**
   * The binary the ADAPTER's own package installs, when the launch line prefers
   * a pinned `npx` run of that package. A global install writes this name onto
   * PATH; the update route points the harness at it so the install is the one
   * that actually runs (see `routes/harness/update.ts`).
   */
  agentBin?: string;
  /** Where the newest version number is read for a self/own harness. */
  latest?: HarnessLatestSource | readonly HarnessLatestSource[];
  /** Where the command must run, when it is not the agent's own cwd. */
  note?: string;
}

export const HARNESS_UPDATE_FACTS: Readonly<Partial<Record<HarnessId, HarnessUpdateFacts>>> = {
  'omp-acp': {
    kind: 'self',
    // omp owns its install mechanics (binary download, launcher retirement,
    // verification), and Kabmo already drives them for `omp update`.
    command: 'omp update',
    note: 'Updated through the Oh-My-Pi entry above — omp owns its own installer.',
  },
  claude: {
    // The package the PROBE reports, and therefore the one the comparison is
    // against: `initialize` answers `@agentclientprotocol/claude-agent-acp` 0.100.0.
    // Pointing this at `@anthropic-ai/claude-code` (2.1.318) put two different
    // number lines side by side and reported an "update" from 0.100 to 2.1 — a
    // fabricated comparison, measured on a real probe.
    kind: 'npm',
    pkg: '@agentclientprotocol/claude-agent-acp',
    // The launch line runs `npx -y …@0.100.0`; the install writes this binary,
    // and the route repoints the harness at it after a successful update.
    agentBin: 'claude-agent-acp',
    // The CLI underneath has its own updater (`claude update`), and the adapter
    // pins the CLI version it bridges — so the adapter install alone can leave a
    // stale CLI behind. Both lines are named.
    command: 'claude update',
    cli: { bin: 'claude', name: 'Claude Code', pkg: '@anthropic-ai/claude-code' },
    note: 'The row reports the ADAPTER; `claude --version` is the CLI underneath.',
  },
  codex: {
    // Same rule as claude: the package the probe reports is the one the number
    // is compared against.
    kind: 'npm',
    pkg: '@agentclientprotocol/codex-acp',
    agentBin: 'codex-acp',
    command: 'codex update',
    cli: { bin: 'codex', name: 'codex', pkg: '@openai/codex' },
    note: 'The row reports the ADAPTER; `codex --version` is the CLI underneath.',
  },
  opencode: {
    kind: 'self',
    command: 'opencode upgrade',
    // OpenCode 2 ships from GitHub releases; 1.x is the `opencode-ai` npm
    // package. Picking by installed major avoids comparing across channels.
    latest: [
      { kind: 'npm', pkg: 'opencode-ai', major: 1 },
      { kind: 'github', repo: 'anomalyco/opencode', major: 2 },
    ],
    note: 'The CLI updates itself; Kabmo runs its own subcommand rather than replacing the install.',
  },
  'command-code': {
    kind: 'self',
    command: 'cmd update',
    latest: { kind: 'npm', pkg: 'command-code' },
    note: 'The CLI updates itself (`cmd update`), which Kabmo runs for you.',
  },
  antigravity: {
    kind: 'own',
    command: 'curl -fsSL https://antigravity.google/install.sh | bash',
    latest: { kind: 'github', repo: 'google-antigravity/antigravity-cli' },
    note: 'Installed by Google’s own script; Kabmo reports the version but does not replace the binary.',
  },
  pi: {
    kind: 'npm',
    pkg: 'pi-acp',
    agentBin: 'pi-acp',
    cli: { bin: 'pi', name: 'pi', pkg: '@earendil-works/pi-coding-agent' },
    // The ADAPTER is on npm; the agent it drives is not, so the note names both.
    note: 'The row reports the ADAPTER; the `pi` binary it drives versions separately.',
  },
  omo: {
    // Same adapter as pi: the probe reports `pi-acp`, while the CLI underneath
    // is OmO Native (`omo --version`), which updates through its own installer.
    kind: 'npm',
    pkg: 'pi-acp',
    agentBin: 'pi-acp',
    cli: { bin: 'omo', name: 'OmO' },
    note: 'The row reports the ADAPTER; the `omo` binary updates with its own installer (`omo update`).',
  },
  qwen: { kind: 'npm', pkg: '@qwen-code/qwen-code' },
  kimi: { kind: 'npm', pkg: '@moonshot-ai/kimi-code' },
  minimax: { kind: 'npm', pkg: '@minimax-ai/code' },
  dsh: {
    kind: 'npm',
    // The PROBE reports the ACP surface inside `dsh` (measured: agent
    // `deepseek-harness-acp` 0.0.1), which is NOT the installed CLI's version
    // (`dsh --version` is 0.2.2-rc.1). Comparing 0.0.1 against the package's
    // 0.2.2 planned an install of the version already on disk on every press.
    // The CLI is therefore the part that carries the package and the comparison;
    // the agent line stays report-only.
    cli: { bin: 'dsh', name: 'deepseek-harness', pkg: '@deepseek-ai/dsh' },
    note: 'The row reports the `dsh` CLI; the ACP server it hosts reports its own version underneath.',
  },
  cursor: { kind: 'own', command: 'cursor-agent update', note: 'Cursor moves through its own installer.' },
  // The ADAPTER is the npm package the probe reports; the `zcode` CLI it drives
  // ships with the desktop app (or the vendor's own installer), so its version
  // is shown on its own line and never replaced by a registry install.
  zcode: {
    kind: 'npm',
    pkg: 'zcode-acp-server',
    agentBin: 'zcode-acp-server',
    cli: { bin: 'zcode', name: 'ZCode', pkg: 'zcode-app-cli' },
    note: 'The row reports the ACP bridge; the ZCode CLI it drives installs with the desktop app.',
  },
  jcode: {
    kind: 'self',
    command: 'jcode update',
    latest: { kind: 'github', repo: '1jehuang/jcode' },
    note: 'The CLI updates itself (and checks on launch); Kabmo runs its own subcommand rather than replacing the install.',
  },
  grok: {
    kind: 'self',
    command: 'grok update',
    note: 'The CLI updates itself (`grok update`, plus `[cli] auto_update`); Kabmo runs its own subcommand.',
  },
  hermes: {
    kind: 'self',
    command: 'hermes update',
    note: 'The CLI updates itself (`hermes update`, which also adds the `hermes-acp` launcher to older installs); Kabmo runs its own subcommand.',
  },
};

/** The facts for a harness, or "Kabmo knows nothing about updating it". */
export function harnessUpdateFacts(id: string | null | undefined): HarnessUpdateFacts | null {
  return id ? (HARNESS_UPDATE_FACTS as Record<string, HarnessUpdateFacts | undefined>)[id] ?? null : null;
}

/**
 * The npm package Kabmo may INSTALL for a harness, or null.
 *
 * A `self`/`own` harness gets null here even when its version can be READ from a
 * source (`harnessLatestSources`): the install is the vendor's, not Kabmo's.
 */
export function latestSourceFor(id: string | null | undefined): string | null {
  const facts = harnessUpdateFacts(id);
  return facts?.kind === 'npm' ? facts.pkg ?? null : null;
}

/** Every version source a harness names, in the order the facts declare them. */
export function harnessLatestSources(id: string | null | undefined): readonly HarnessLatestSource[] {
  const facts = harnessUpdateFacts(id);
  if (!facts) return [];
  const latest = facts.latest;
  if (latest) return 'kind' in latest ? [latest] : latest;
  if (facts.kind === 'npm' && facts.pkg) return [{ kind: 'npm', pkg: facts.pkg }];
  return [];
}

/**
 * The source that answers for THIS installed version.
 *
 * A source restricted to another major is never returned: a missing/late
 * version must show no comparison, not a number from a different product line.
 */
export function latestSourceForVersion(
  id: string | null | undefined,
  installedVersion: string | null,
): HarnessLatestSource | null {
  const sources = harnessLatestSources(id);
  if (sources.length === 0) return null;
  const majorMatch = installedVersion ? /^v?(\d+)/i.exec(installedVersion.trim()) : null;
  const major = majorMatch ? Number.parseInt(majorMatch[1] as string, 10) : null;
  if (major !== null) {
    const matching = sources.find((source) => source.major === major);
    if (matching) return matching;
  }
  return sources.find((source) => source.major === undefined) ?? null;
}

/**
 * How a "latest version" was learned, so the UI can say what it knows instead of
 * presenting every number as the same kind of fact.
 */
export type LatestBasis = 'npm' | 'self' | 'unknown';

export function latestBasis(id: string | null | undefined): LatestBasis {
  const facts = harnessUpdateFacts(id);
  if (!facts) return 'unknown';
  return facts.kind === 'npm' ? 'npm' : 'self';
}
