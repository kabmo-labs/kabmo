/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Bare specifiers the production server bundle loads from `node_modules`.
 *
 * They are NOT build tooling imports: each entry either selects a native binary
 * for the platform it runs on, or is only needed when a plugin stylesheet is
 * compiled. Bun's bundler resolves every string-literal `require` it sees at
 * BUILD time, and replaces an unresolvable one with `throw new Error("Cannot
 * require module …")`. For Tailwind 4.3's oxide loader that is fatal: the
 * platform packages live in sibling packages, so every branch became a stub in
 * the bundle, and the published prod server died on boot with "Cannot find
 * native binding" instead of listening. Keeping the entry points external lets
 * the loader run from the install and pick the user's own platform.
 *
 * `*.html` is the other kind of exception: the dev-only branch that imports the
 * shell resolves it at runtime, and production reads the file instead.
 *
 * Shared with `scripts/build-client.ts` and its regression test so the list has
 * one owner.
 */
export const SERVER_EXTERNALS = [
  '*.html',
  'sherpa-onnx-node',
  'postcss',
  '@tailwindcss/postcss',
] as const;
