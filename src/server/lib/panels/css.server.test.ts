/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The per-plugin stylesheet builder.
 *
 * The property this suite pins is the one the old contract could not give a
 * plugin: a class it writes has a RULE. Before this pipeline, Tailwind ran only
 * over the app's own sources, so `max-w-[37rem]` in a third-party panel matched
 * nothing — no error, just a panel that looked different from every other one.
 *
 * A real Tailwind pass runs against a real temp plugin: the behaviour under
 * test is the interaction between the host's `@theme`, the explicit source
 * scan, and the authored CSS appended after it, and a stub would exercise none
 * of those.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  GENERATED_CSS_FILE,
  buildPluginStylesheet,
  extractThemeBlock,
  pluginCssInput,
  resolvePluginCssPath,
} from '@/server/lib/panels/css.server';
import type { PanelPluginManifest } from '@/shared/types';

let root = '';

const manifest: PanelPluginManifest = {
  id: 'demo',
  name: 'Demo',
  version: '1.0.0',
  app: 'dist/app.js',
  css: 'panel.css',
};

function writeFile(relative: string, content: string): void {
  const target = join(root, relative);
  fs.mkdirSync(join(target, '..'), { recursive: true });
  fs.writeFileSync(target, content);
}

beforeEach(() => {
  root = fs.mkdtempSync(join(tmpdir(), 'kabmo-plugin-css-'));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('extractThemeBlock', () => {
  test('returns the whole block even when a comment contains a brace', () => {
    const css = [
      '@import "tailwindcss";',
      '@theme {',
      '  /* a comment with a } in it */',
      '  --color-ink: var(--theme-ink);',
      '}',
      '@layer base { :root { --x: 1; } }',
    ].join('\n');

    expect(extractThemeBlock(css)).toBe(
      ['@theme {', '  /* a comment with a } in it */', '  --color-ink: var(--theme-ink);', '}'].join('\n'),
    );
  });

  test('null when the stylesheet has no theme', () => {
    expect(extractThemeBlock('@layer base { :root { --x: 1; } }')).toBeNull();
  });
});

describe('pluginCssInput', () => {
  test('scans the plugin and the kit with automatic detection off', () => {
    writeFile('src/app.tsx', 'export default {};');

    const input = pluginCssInput(root, '@theme { --color-ink: red; }', '/kit/src');

    expect(input).toContain('source(none)');
    expect(input).toContain(`@source ${JSON.stringify(join(root, 'src'))};`);
    expect(input).toContain('@source "/kit/src";');
  });
});

describe('buildPluginStylesheet', () => {
  test('compiles the plugin’s own classes against the host theme', async () => {
    writeFile('src/app.tsx', 'export default () => <div class="bg-paper max-w-[37rem]" />;');

    const result = await buildPluginStylesheet(root, manifest);
    expect(result.ok).toBe(true);

    const css = await Bun.file(join(root, GENERATED_CSS_FILE)).text();
    // Both classes exist: one a theme token, one an arbitrary value the app
    // never used — the exact case that used to be a silent no-op.
    expect(css).toContain('.bg-paper');
    expect(css).toContain('.max-w-\\[37rem\\]');
    // The theme layer is moved onto the scope root, because the served sheet
    // lives inside `@scope ([data-plugin-surface="demo"])`.
    expect(css).toContain('@layer theme');
    expect(css).toContain(':scope');
    expect(css).not.toContain(':root, :host');
    // Only the plugin's own sources were scanned.
    expect(css).not.toContain('.prose-content');
  });

  test('appends authored CSS after the utilities', async () => {
    writeFile('src/app.tsx', 'export default () => <div class="bg-paper" />;');
    writeFile('panel.css', '.own-marker { color: red; }');

    const result = await buildPluginStylesheet(root, manifest);
    expect(result.ok).toBe(true);

    const css = await Bun.file(join(root, GENERATED_CSS_FILE)).text();
    expect(css.indexOf('.own-marker')).toBeGreaterThan(css.indexOf('.bg-paper'));
  });
});

describe('resolvePluginCssPath', () => {
  test('the generated sheet wins over a declared one', async () => {
    writeFile('panel.css', '.a {}');
    writeFile(GENERATED_CSS_FILE, '.b {}');

    expect(resolvePluginCssPath(root, 'panel.css')).toBe(GENERATED_CSS_FILE);
  });

  test('a hand-built plugin keeps its declared sheet', () => {
    writeFile('panel.css', '.a {}');

    expect(resolvePluginCssPath(root, 'panel.css')).toBe('panel.css');
  });

  test('null when neither exists', () => {
    expect(resolvePluginCssPath(root, 'panel.css')).toBeNull();
  });
});
