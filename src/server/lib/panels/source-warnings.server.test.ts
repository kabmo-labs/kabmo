/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The advisory warnings `kabmo plugin build` prints.
 *
 * A warning must name the control to use, once per file — a plugin with six
 * selects should get one sentence, not six — and it must never be produced by a
 * test file that renders the raw control on purpose.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pluginSourceWarnings } from '@/server/lib/panels/source-warnings.server';

let root = '';

function write(relative: string, source: string): void {
  const path = join(root, relative);
  fs.mkdirSync(join(path, '..'), { recursive: true });
  fs.writeFileSync(path, source);
}

beforeEach(() => {
  root = fs.mkdtempSync(join(tmpdir(), 'kabmo-source-warnings-'));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('pluginSourceWarnings', () => {
  test('names each offending pattern once per file', async () => {
    write(
      'src/app.tsx',
      [
        'export const A = () => <select><option /></select>;',
        'export const B = () => <select />;',
        'export const C = () => <input type="checkbox" />;',
        'export const D = () => <div class="fixed inset-0" />;',
        'export const E = () => <header />;',
      ].join('\n'),
    );

    const warnings = await pluginSourceWarnings(root);
    expect(warnings).toHaveLength(4);
    expect(warnings.some((line) => line.includes('Picker'))).toBe(true);
    expect(warnings.some((line) => line.includes('Checkbox'))).toBe(true);
    expect(warnings.some((line) => line.includes('Dialog'))).toBe(true);
    expect(warnings.some((line) => line.includes('PanelHeader'))).toBe(true);
    // The select appears twice; it must still be one warning.
    expect(warnings.filter((line) => line.includes('Picker'))).toHaveLength(1);
  });

  test('ignores test files and a clean plugin', async () => {
    write('src/app.tsx', 'export const A = () => <Picker />;');
    write('src/app.test.tsx', 'export const A = () => <select />;');

    expect(await pluginSourceWarnings(root)).toEqual([]);
  });
});
