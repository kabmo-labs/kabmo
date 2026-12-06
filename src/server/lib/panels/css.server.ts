/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A plugin's stylesheet, COMPILED — Tailwind for the plugin's own source.
 *
 * A plugin renders into the host's document, so it inherits the host's theme
 * variables and fonts for free. What it does NOT inherit is the host's utility
 * stylesheet: Tailwind generates classes from the files it scans at build time,
 * and a plugin installed after that build is not one of them. A class such as
 * `max-w-[37rem]` therefore produced NO RULE — silently, because a missing
 * utility is not an error — so a third-party panel looked different depending
 * on which classes the app happened to use.
 *
 * This module closes that gap the way bb does: compile a stylesheet PER PLUGIN
 * from the plugin's own source (plus the UI kit the plugin renders with),
 * against the host's own `@theme` block. Every class the plugin writes is then
 * a class the plugin's stylesheet defines.
 *
 * Five details are load-bearing:
 *
 * - **The theme comes from the host.** `src/client/tailwind.css` is read and
 *   its `@theme` block is reused verbatim, so a plugin's `bg-paper` resolves to
 *   `var(--color-paper)` — the same token, the same palettes, no second design
 *   system.
 * - **Automatic content detection is OFF.** `source(none)` on the utilities
 *   import, plus explicit `@source` lines, is what keeps the app's own classes
 *   out of the plugin's sheet. Without it Tailwind scanned the whole project
 *   and shipped ~150 kB of rules the plugin never used (measured: 151,540 bytes
 *   vs 17,555 for `github-actions`).
 * - **The kit is scanned too.** A plugin's `Panel`/`Button` are the kit's
 *   components, so their classes have to be in the plugin's sheet even when the
 *   plugin's own files never name them.
 * - **Theme variables move to `:scope`.** The compiled sheet is served inside
 *   `@scope ([data-plugin-surface="<id>"])`; a `:root, :host` selector inside
 *   that scope matches nothing, so the variables would not reach the surface.
 *   `:scope` is the scope root (verified in Chromium), which is the element the
 *   host marks and the plugin's DOM inherits from.
 * - **Authored CSS wins.** Anything the plugin wrote — a declared stylesheet,
 *   or CSS `Bun.build` emitted for an imported one — is appended after the
 *   utilities, so a plugin can still override a token for its own markup.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import type { PanelPluginManifest } from '@/shared/types';
import { packageDir } from '@/server/lib/fs/package-root';
import { kabmoPackageDirs } from '@/server/lib/panels/link.server';

/** The stylesheet Kabmo builds for every plugin with an app entry. */
export const GENERATED_CSS_FILE = 'dist/plugin.css';

/** Directories a plugin's own markup may live in. */
const SOURCE_DIRS = ['src', 'components'];

/** Root-level entry files, for a plugin with no `src/` folder. */
const SOURCE_FILES = ['app.tsx', 'app.ts'];

/** The stylesheet the host's tokens are declared in. */
const HOST_THEME_FILE = 'src/client/tailwind.css';

interface CssBuildOk {
  ok: true;
  cssPath: string;
}

interface CssBuildFailure {
  ok: false;
  reason: string;
}

export type PluginCssBuildResult = CssBuildOk | CssBuildFailure;

/**
 * The `@theme { … }` block from a stylesheet, or null.
 *
 * A brace count that skips comments and strings: the block contains prose with
 * parentheses, and a naive `indexOf('}')` would cut the theme in half the first
 * time a comment mentioned a brace.
 */
export function extractThemeBlock(css: string): string | null {
  const match = /(^|\n)\s*@theme\b/.exec(css);
  if (!match) return null;
  const start = match.index + match[0].indexOf('@theme');
  const open = css.indexOf('{', start);
  if (open < 0) return null;

  let depth = 0;
  let index = open;
  while (index < css.length) {
    const char = css[index];
    if (char === '/' && css[index + 1] === '*') {
      const end = css.indexOf('*/', index + 2);
      index = end < 0 ? css.length : end + 2;
      continue;
    }
    if (char === '"' || char === "'") {
      index = endOfString(css, index);
      continue;
    }
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(start, index + 1);
    }
    index += 1;
  }
  return null;
}

/** The index just past the string literal that opens at `start`. */
function endOfString(css: string, start: number): number {
  const quote = css[start];
  let index = start + 1;
  while (index < css.length) {
    if (css[index] === '\\') {
      index += 2;
      continue;
    }
    if (css[index] === quote) return index + 1;
    index += 1;
  }
  return css.length;
}

/**
 * The stylesheet a plugin's panels should load, or null.
 *
 * The GENERATED sheet wins over a declared one: it already contains everything
 * the plugin authored, while a manifest written before this build exists still
 * names its source (`panel.css`, `dist/app.css`). A hand-built plugin that never
 * runs this pipeline keeps its declared file.
 */
export function resolvePluginCssPath(root: string, declared: string | undefined): string | null {
  if (existsSync(join(root, GENERATED_CSS_FILE))) return GENERATED_CSS_FILE;
  if (declared && existsSync(join(root, declared))) return declared;
  return null;
}

/** The directories/files to scan for class names, as absolute paths. */
function sourcePaths(root: string): string[] {
  const out: string[] = [];
  for (const dir of SOURCE_DIRS) {
    const path = join(root, dir);
    if (existsSync(path)) out.push(path);
  }
  for (const file of SOURCE_FILES) {
    const path = join(root, file);
    if (existsSync(path)) out.push(path);
  }
  return out;
}

/** The UI kit's source directory, so the kit's own classes are generated. */
function uiKitSource(): string | null {
  const dir = kabmoPackageDirs()['@kabmo-labs/kabmo-ui'];
  if (!dir) return null;
  const source = join(dir, 'src');
  return existsSync(source) ? source : null;
}

/** The host's `@theme` block, read once per build. */
async function hostTheme(): Promise<string> {
  const path = join(packageDir(), HOST_THEME_FILE);
  if (!existsSync(path)) {
    throw new Error(`the host stylesheet ${HOST_THEME_FILE} was not found; cannot compile a plugin theme`);
  }
  const css = await Bun.file(path).text();
  const theme = extractThemeBlock(css);
  if (!theme) throw new Error(`the host stylesheet ${HOST_THEME_FILE} has no @theme block`);
  return theme;
}

/** The prepared input for Tailwind: host theme, explicit sources, utilities only. */
export function pluginCssInput(root: string, theme: string, kit: string | null): string {
  const sources = sourcePaths(root);
  const lines = [
    '@import "tailwindcss/theme.css" layer(theme);',
    theme,
    '@import "tailwindcss/utilities" layer(utilities) source(none);',
    ...sources.map((path) => `@source ${JSON.stringify(path)};`),
    ...(kit ? [`@source ${JSON.stringify(kit)};`] : []),
  ];
  return `${lines.join('\n')}\n`;
}

/**
 * Move the compiled theme variables onto the scope root.
 *
 * `@layer theme` is kept — it is where Tailwind puts the variables — but its
 * `:root, :host` selector cannot match inside `@scope`, so the declaration would
 * be dropped on the floor. `:scope` is the element the scope is rooted at.
 */
function relocateThemeVariables(css: string): string {
  const ast = postcss.parse(css);
  ast.walkRules((rule) => {
    const compact = rule.selector.replace(/\s+/g, '');
    if (compact === ':root,:host' || compact === ':host,:root') rule.selector = ':scope';
  });
  return ast.toString();
}

/** The authored CSS to append: every emitted sheet, plus the declared one. */
async function authoredCss(root: string, declared: string | undefined): Promise<string> {
  const seen = new Set<string>();
  const parts: string[] = [];
  const add = async (relativePath: string) => {
    const path = join(root, relativePath);
    if (seen.has(path) || !existsSync(path)) return;
    seen.add(path);
    parts.push(await Bun.file(path).text());
  };

  const emitted = [...new Bun.Glob('dist/**/*.css').scanSync({ cwd: root })].sort();
  for (const file of emitted) {
    if (file === GENERATED_CSS_FILE) continue;
    await add(file);
  }
  if (declared) await add(declared);
  return parts.join('\n');
}

/**
 * Build `dist/plugin.css` for one plugin: compiled Tailwind, then authored CSS.
 *
 * The caller only invokes this for a plugin Kabmo bundles itself. A plugin with
 * its own `build` script owns its output, including its CSS pipeline, and the
 * generated file would fight whatever that script emits.
 */
export async function buildPluginStylesheet(
  root: string,
  manifest: PanelPluginManifest,
): Promise<PluginCssBuildResult> {
  try {
    const theme = await hostTheme();
    const kit = uiKitSource();
    const input = pluginCssInput(root, theme, kit);

    const compiled = await postcss([tailwind()]).process(input, {
      from: join(packageDir(), HOST_THEME_FILE),
    });
    const authored = await authoredCss(root, manifest.css);
    const css = `${relocateThemeVariables(compiled.css)}\n${authored}`.trimEnd();

    const target = join(root, GENERATED_CSS_FILE);
    await Bun.write(target, `${css}\n`);
    return { ok: true, cssPath: GENERATED_CSS_FILE };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}
