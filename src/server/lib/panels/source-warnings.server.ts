/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Advisory warnings for a plugin's SOURCE, printed by `kabmo plugin build`.
 *
 * The host cannot stop a plugin writing a native `<select>` or its own modal
 * shell — that is valid TSX and renders. What it can do is name the kit
 * component that already behaves correctly, at the one moment the author is
 * looking at the build. A warning is not a failure: a plugin that genuinely
 * needs a control the kit does not have must still build.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';

interface Rule {
  pattern: RegExp;
  message: string;
}

const RULES: readonly Rule[] = [
  { pattern: /<select\b/, message: 'native <select> — use Picker from @kabmo-labs/kabmo-ui/components' },
  { pattern: /type=["']checkbox["']/, message: 'raw checkbox — use Checkbox from @kabmo-labs/kabmo-ui/components' },
  { pattern: /fixed inset-0/, message: 'hand-rolled modal scrim — use Dialog or Sheet from @kabmo-labs/kabmo-ui/components' },
  { pattern: /<header\b/, message: 'hand-rolled header — use PanelHeader, Sheet or ColumnHeader' },
];

/** The source files worth scanning: the app entry and its `src/` tree. */
function sourceFiles(root: string): string[] {
  const files = new Set<string>();
  for (const candidate of ['src/app.tsx', 'src/app.ts', 'app.tsx', 'app.ts']) {
    const path = join(root, candidate);
    if (existsSync(path)) files.add(path);
  }
  const dir = join(root, 'src');
  if (!existsSync(dir)) return [...files];
  for (const relative of new Bun.Glob('**/*.{ts,tsx}').scanSync({ cwd: dir })) {
    // A test may legitimately render the raw control to prove a rule.
    if (/\.test\.[jt]sx?$/.test(relative)) continue;
    files.add(join(dir, relative));
  }
  return [...files].sort();
}

/**
 * The warnings for one plugin directory.
 *
 * One message per rule and file, not per occurrence: a file with six buttons
 * is one thing to fix, and a build log that repeats the same sentence six times
 * is a log the author scrolls past.
 */
export async function pluginSourceWarnings(root: string): Promise<string[]> {
  const warnings: string[] = [];
  for (const file of sourceFiles(root)) {
    let source: string;
    try {
      source = await Bun.file(file).text();
    } catch {
      continue;
    }
    for (const rule of RULES) {
      if (!rule.pattern.test(source)) continue;
      const relative = file.slice(root.length + 1);
      warnings.push(`${relative}: ${rule.message}`);
    }
  }
  return warnings;
}
