/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The production server bundle must not inline the Tailwind native stack.
 *
 * Bun's bundler replaces a string-literal `require` it cannot resolve with
 * `throw new Error("Cannot require module …")`. Tailwind 4.3's oxide loader
 * picks a platform binding through several such requires, so an inlined loader
 * leaves the published prod server unable to start at all: v0.62.0 booted into
 * "Cannot find native binding" before it listened. The evidential assertion is
 * the emitted bundle's own stub text — with the externals in place the stack
 * stays a runtime import and the stub is absent.
 */

import { describe, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SERVER_EXTERNALS } from '@/server/lib/bundler/server-externals';

describe('production server externals', () => {
  test('the Tailwind/PostCSS stack stays a runtime import', async () => {
    const outdir = await mkdtemp(join(tmpdir(), 'kabmo-server-externals-'));
    try {
      const result = await Bun.build({
        // The real consumer of both packages is the CSS compiler, so bundling
        // it is what reproduces the failure — not a probe that imports them
        // directly.
        entrypoints: [join(import.meta.dir, 'css.ts')],
        target: 'bun',
        format: 'esm',
        splitting: false,
        minify: true,
        external: [...SERVER_EXTERNALS],
        outdir,
        naming: { entry: '[name].[ext]', chunk: '[name].[ext]', asset: '[name].[ext]' },
      });
      expect(result.logs.filter((log) => log.level === 'error')).toEqual([]);
      expect(result.success).toBe(true);

      const bundle = await Bun.file(join(outdir, 'css.js')).text();
      expect(bundle).not.toContain('Cannot require module');
      expect(bundle).toContain('@tailwindcss/postcss');
    } finally {
      await rm(outdir, { recursive: true, force: true });
    }
  });
});
