/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The bundled plugins' UI contract.
 *
 * Every rule here is a regression the kit now prevents but a source file can
 * still reintroduce: a native select, a hand-rolled scrim, another `<header>`,
 * or a right panel that keeps drawing its own title. The check is static and
 * fast on purpose — it runs on every `bun test`, not only when a browser spec
 * happens to open the panel.
 */

import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dir, '../../../../marketplace/plugins');

function pluginDirs(): string[] {
  return [...new Bun.Glob('*/package.json').scanSync({ cwd: ROOT })]
    .map((entry) => entry.slice(0, entry.indexOf('/')))
    .filter((name) => existsSync(join(ROOT, name, 'src')))
    .sort();
}

function sourceFiles(plugin: string): string[] {
  const dir = join(ROOT, plugin, 'src');
  return [...new Bun.Glob('**/*.tsx').scanSync({ cwd: dir })]
    .filter((entry) => !/\.test\.tsx$/.test(entry))
    .map((entry) => join(dir, entry));
}

const BANNED: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: 'native <select>', pattern: /<select\b/ },
  { label: 'raw checkbox', pattern: /type=["']checkbox["']/ },
  { label: 'hand-rolled modal scrim', pattern: /fixed inset-0/ },
  { label: 'hand-rolled <header>', pattern: /<header\b/ },
];

describe('bundled plugin UI contract', () => {
  for (const plugin of pluginDirs()) {
    test(`${plugin} uses the shared controls`, async () => {
      const offenders: string[] = [];
      for (const file of sourceFiles(plugin)) {
        const source = await Bun.file(file).text();
        for (const rule of BANNED) {
          if (rule.pattern.test(source)) offenders.push(`${file.slice(ROOT.length + 1)}: ${rule.label}`);
        }
      }
      expect(offenders).toEqual([]);
    });
  }

  for (const plugin of pluginDirs()) {
    test(`${plugin} hands its right panel's title to the host`, async () => {
      const source = await Bun.file(join(ROOT, plugin, 'src', 'app.tsx')).text();
      if (!/\.rightPanel\s*\(/.test(source)) return;
      expect(source).toContain("chrome: 'host'");
    });
  }
});
