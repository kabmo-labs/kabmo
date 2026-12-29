/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Regenerates `src/client/data/settings/omp-schema.json` from the INSTALLED
 * oh-my-pi.
 *
 * The panel's tab/group/label/editor metadata mirrors omp's own settings
 * panel, and the only way to keep it in step is to read omp's registry rather
 * than transcribe it. The JSON sat frozen from the Remix→Elysia migration
 * (2026-09-18) until this script existed: 157 live settings had no row at all,
 * and 12 rows Kabmo still offered were rejected by `omp config get` with
 * `Unknown setting:` — an editor whose write was guaranteed to fail.
 *
 * Source of truth: `orderedSettings()` from the installed
 * `@oh-my-pi/pi-coding-agent`, which imports every settings domain and lists
 * them in panel order. It is imported through omp's OWN source path, because
 * the published package ships `src/` beside `dist/` and `src` is where the
 * definitions live; `dist/cli.js` is a minified bundle whose definitions are
 * `re({…})` calls that only a partial evaluator could read (measured: the
 * enum/`ui` shape survives, but expression-valued defaults do not).
 *
 *   bun run scripts/omp-schema.mjs [--out <path>] [--check]
 *
 * `--check` regenerates in memory and exits non-zero when the file on disk
 * differs, so CI can fail a stale schema instead of shipping one.
 *
 * The package is resolved from, in order: `OMP_SCHEMA_PACKAGE_DIR`, the repo's
 * `node_modules`, Bun's global install, then a cache keyed by the pin in
 * `.github/scripts/install-omp.sh`. A machine whose only `omp` is the
 * standalone binary has no global package; the first three misses provision
 * the pinned package into `$XDG_CACHE_HOME/kabmo/omp-schema/<version>`, which
 * is OUTSIDE PATH, so `bun add -g` is never needed and its bin link can never
 * collide with that binary (`EEXIST`). The version found in any candidate must
 * equal the pin, so a stale global install cannot silently generate a schema
 * for the wrong release.
 *
 * Generation is pinned to ONE platform (see {@link pinGenerationPlatform}):
 * omp's panel metadata is platform-conditional, so an unpinned generator
 * produced a file that differed between a macOS author's machine and the Linux
 * runner the gate runs on.
 */

import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const DEFAULT_OUT = join(REPO, 'src/client/data/settings/omp-schema.json');
const PIN_SCRIPT = join(REPO, '.github/scripts/install-omp.sh');
const CACHE_ROOT = join(
  process.env.XDG_CACHE_HOME || join(process.env.HOME ?? '', '.cache'),
  'kabmo',
  'omp-schema',
);

/** The package omp installs settings from. */
const PACKAGE = '@oh-my-pi/pi-coding-agent';

/** The version the CI pin installs — the schema must be generated from it. */
async function pinnedVersion() {
  const text = await Bun.file(PIN_SCRIPT).text();
  const match = /OMP_VERSION="\$\{OMP_VERSION:-([^}"]+)\}"/.exec(text);
  if (!match?.[1]) throw new Error(`could not read OMP_VERSION from ${PIN_SCRIPT}`);
  return match[1];
}

function hasPackage(dir) {
  return Bun.file(join(dir, 'src/config/all-settings.ts')).size > 0;
}

async function packageVersion(dir) {
  try {
    return JSON.parse(await Bun.file(join(dir, 'package.json')).text()).version;
  } catch {
    return undefined;
  }
}

/** Install the pinned package into the cache, where its `bin` links live on
 *  no PATH and cannot collide with a standalone `omp` binary. */
async function provisionPackage(version) {
  const root = join(CACHE_ROOT, version);
  await mkdir(root, { recursive: true });
  const manifest = join(root, 'package.json');
  if (!(await Bun.file(manifest).exists())) {
    await Bun.write(manifest, `${JSON.stringify({ name: 'kabmo-omp-schema', private: true }, null, 2)}\n`);
  }
  console.error(`omp-schema: provisioning ${PACKAGE}@${version} into ${root}`);
  const bun = Bun.which('bun') ?? process.execPath;
  const child = Bun.spawn([bun, 'add', `${PACKAGE}@${version}`], {
    cwd: root,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  const code = await child.exited;
  const dir = join(root, 'node_modules', PACKAGE);
  if (code !== 0 || !hasPackage(dir)) {
    throw new Error(`could not install ${PACKAGE}@${version} (bun add exited with ${code})`);
  }
  return dir;
}

async function findPackageDir() {
  const version = await pinnedVersion();
  const override = process.env.OMP_SCHEMA_PACKAGE_DIR;
  if (override) {
    if (!hasPackage(override)) {
      throw new Error(`OMP_SCHEMA_PACKAGE_DIR does not contain ${PACKAGE}: ${override}`);
    }
    const found = await packageVersion(override);
    if (found !== version) {
      throw new Error(`OMP_SCHEMA_PACKAGE_DIR points at ${PACKAGE}@${found ?? 'unknown'}, expected ${version}`);
    }
    return override;
  }
  const candidates = [
    join(REPO, 'node_modules', PACKAGE),
    join(dirname(process.execPath), '..', 'install', 'global', 'node_modules', PACKAGE),
    join(process.env.HOME ?? '', '.bun', 'install', 'global', 'node_modules', PACKAGE),
  ];
  for (const dir of candidates) {
    if (hasPackage(dir) && (await packageVersion(dir)) === version) return dir;
  }
  const cached = join(CACHE_ROOT, version, 'node_modules', PACKAGE);
  if (hasPackage(cached)) return cached;
  return provisionPackage(version);
}

/** omp's tab order and labels, read from the installed package rather than
 *  restated here — a tab added upstream must appear in the panel without an
 *  edit.
 *
 *  19.2.0 moved both out of `pi-tui` (which no longer ships a settings
 *  surface): the order now sits beside the setting types in
 *  `config/settings-defs.ts`, and each tab's label in the page metadata the
 *  rebuilt settings window reads (`ui/overlays/settings/pages.ts`). The old
 *  `src/overlays/settings-defs.ts` import path answers ENOENT, so a bump
 *  without this change fails the schema gate instead of generating. */
async function readTabs(pkgDir) {
  const [defs, pages] = await Promise.all([
    import(join(pkgDir, 'src/config/settings-defs.ts')),
    import(join(pkgDir, 'src/ui/overlays/settings/pages.ts')),
  ]);
  return { order: defs.SETTING_TABS, meta: pages.SETTINGS_PAGES };
}

/**
 * Generate against ONE platform, so the committed artifact is deterministic.
 *
 * omp's panel metadata is platform-conditional in exactly one EVALUATED place:
 * `modes/settings.ts` appends an `apple` option to `spelling.autocomplete` under
 * `process.platform === "darwin"`. The Kabmo ships one schema for every client
 * and CI runs on Linux, so generating against whatever host happened to run the
 * script made the gate fail for a file produced on macOS — measured, the only
 * diff was that one option and everything else was byte-identical.
 *
 * The schema is generated against the macOS view because it is the SUPERSET:
 * `definition.values` (the vocabulary omp actually accepts) is the same on every
 * platform, so the extra entry is a display label, and a non-macOS client simply
 * never picks it. omp's own macOS-only ROWS are already platform-independent
 * here — they carry `ui.condition: "macOS"`, a string the panel evaluates.
 *
 * The native addon must load BEFORE the pin: it validates the RUNNING platform
 * against its own build and refuses a mismatch, which is why pinning first
 * answers `Failed to load pi_natives native addon for darwin-arm64` on Linux.
 */
async function pinGenerationPlatform(pkgDir) {
  await import(pkgDir.replace(/pi-coding-agent$/, 'pi-natives'));
  Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });
}

/**
 * Pin the clock for the same reason the platform is pinned: omp's panel
 * metadata can be DATE-conditional, so a generation on one day produces a
 * file the gate rejects the next. `PAUSED_PROVIDER_CHOICES` in
 * `config/model-settings.ts` calls `providerDisabledReason()`, which compares
 * each provider's `disabledFrom` with `Date.now()` at import time — measured
 * at 19.8.15: generated 2026-12-28 it omitted `inception`; regenerated
 * 2026-12-29 it added the option ("Inception shut down the Mercury API after
 * 2026-12-28") on an otherwise untouched tree.
 *
 * The clock sits past every scheduled disable the pinned package declares
 * (the latest at 19.8.15 is 2026-12-29), so all declared providers are in
 * the options list on every machine and every day — the same SUPERSET choice
 * made for the macOS platform view, since each option is one omp accepts.
 */
function pinGenerationTime() {
  const pinned = 4_102_444_800_000; // 2100-01-01T00:00:00Z
  Date.now = () => pinned;
}

/** One schema entry, in Kabmo's `SchemaEntry` shape. */
function toEntry(definition) {
  const entry = { type: definition.type };
  if (definition.default !== undefined) entry.default = definition.default;
  if (Array.isArray(definition.values)) entry.values = definition.values;
  // `definition` is the raw `SettingDefinition`, not the `Setting` instance:
  // the marker is `credential`, and `isCredential` (a getter on the instance)
  // never exists here. Reading the getter left every credential row unmasked.
  if (definition.credential === true || definition.ui?.secret === true) entry.credential = true;
  entry.ui = { ...definition.ui };
  return entry;
}

async function build() {
  const pkgDir = await findPackageDir();
  await pinGenerationPlatform(pkgDir);
  pinGenerationTime();
  const [{ orderedSettings }, { order, meta }] = await Promise.all([
    import(join(pkgDir, 'src/config/all-settings.ts')),
    readTabs(pkgDir),
  ]);

  const settings = orderedSettings();
  const entries = {};
  const groupsByTab = new Map(order.map((tab) => [tab, []]));

  for (const { definition } of settings) {
    const ui = definition?.ui;
    // A setting with no `ui` has no row in omp's own panel either — Kabmo
    // renders the panel surface, so it is deliberately not carried.
    if (!ui?.tab || !ui.label) continue;
    entries[definition.id] = toEntry(definition);
    const groups = groupsByTab.get(ui.tab);
    if (groups && ui.group && !groups.includes(ui.group)) groups.push(ui.group);
  }

  return {
    source: `${PACKAGE} ${order.length} tabs / ${settings.length} settings`,
    tabs: order.map((id) => ({
      id,
      label: meta[id]?.label ?? id,
      groups: groupsByTab.get(id) ?? [],
    })),
    entries,
  };
}

const outIndex = process.argv.indexOf('--out');
const outPath = outIndex >= 0 ? resolve(process.argv[outIndex + 1]) : DEFAULT_OUT;
const check = process.argv.includes('--check');

const schema = await build();
const json = `${JSON.stringify(schema, null, 2)}\n`;

if (check) {
  const current = (await Bun.file(outPath).exists()) ? await Bun.file(outPath).text() : '';
  if (current !== json) {
    console.error(`${outPath} is stale — run: bun run scripts/omp-schema.mjs`);
    process.exit(1);
  }
  console.log(`${outPath} is up to date (${Object.keys(schema.entries).length} entries)`);
} else {
  await Bun.write(outPath, json);
  console.log(`wrote ${outPath}: ${schema.tabs.length} tabs, ${Object.keys(schema.entries).length} entries`);
}
