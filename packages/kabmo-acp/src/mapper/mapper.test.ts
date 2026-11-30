/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The pure ACP content helpers the mapper feeds the renderers with.
 *
 * Split from `frames.test.ts` when the v2 cases pushed that file past the line
 * ceiling; these cases do not need the accumulator.
 */

import { describe, expect, test } from 'bun:test';
import { acpContentDetails, acpContentText, acpToolDetails, acpToolOutput, acpToolTarget } from './mapper';

describe('acp mapper helpers', () => {
  test('both measured content shapes yield text', () => {
    expect(acpContentText([{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }])).toBe('a\nb');
    expect(acpContentText([{ type: 'content', content: { type: 'text', text: 'wrapped' } }])).toBe('wrapped');
    expect(acpContentText('plain')).toBe('plain');
    // MCP-style tool output: the embedded text is readable, a link is named.
    expect(acpContentText([{ type: 'resource', resource: { uri: 'file:///a.txt', text: 'hello' } }])).toBe('hello');
    expect(acpContentText([{ type: 'resource', resource: { uri: 'file:///a.bin', blob: 'AA==' } }]))
      .toBe('[binary resource file:///a.bin]');
    expect(acpContentText([{ type: 'resource_link', uri: 'file:///a.md', name: 'a.md' }]))
      .toBe('a.md (file:///a.md)');
  });

  test('rawOutput keeps omp-shaped fallbacks', () => {
    expect(acpToolOutput({ content: [{ type: 'text', text: 'x' }] })).toBe('x');
    expect(acpToolOutput({ output: 'y' })).toBe('y');
    expect(acpToolOutput(null)).toBe('');
  });

  test('opencode puts the text under metadata.output', () => {
    expect(acpToolOutput({ metadata: { output: 'from metadata' } })).toBe('from metadata');
  });

  test('an error-only failure still yields its message', () => {
    expect(acpToolOutput({ metadata: {}, error: 'blocked by the guard' })).toBe('blocked by the guard');
  });

  test('a generic command result joins stdout and stderr', () => {
    expect(acpToolOutput({ exitCode: 0, stdout: 'out\n', stderr: 'err' })).toBe('out\nerr');
    expect(acpToolOutput({ stderr: 'only err' })).toBe('only err');
    expect(acpToolOutput({ output_for_prompt: 'prompt text' })).toBe('prompt text');
  });

  test('codex-acp nests the adapter result under result', () => {
    // Measured on 2.12.1: `{result:{content:[…]}, error:null}`. Reading only
    // the top level left every MCP card blank.
    expect(acpToolOutput({ result: { content: [{ type: 'text', text: '{"ok":true}' }] }, error: null }))
      .toBe('{"ok":true}');
    expect(acpToolOutput({ result: { content: [], structuredContent: { error: 'invalid query' } }, error: null }))
      .toBe('invalid query');
  });

  test('a connector payload in structuredContent wins over the status line', () => {
    // Measured on codex-acp 2.12.1: `content` says "Action completed." while
    // `structuredContent.content[]` carries the answer.
    expect(acpToolOutput({
      result: {
        content: [{ type: 'text', text: 'Action completed.' }],
        structuredContent: {
          content: [{ type: 'text', text: 'No connected Codex document sessions were found.' }],
          structuredContent: { executors: [] },
          isError: false,
        },
        _meta: null,
      },
      error: null,
    })).toBe('No connected Codex document sessions were found.');
  });

  test('opencode command metadata becomes the details the Bash panel reads', () => {
    expect(acpToolDetails({ metadata: { exit: 1, truncated: true, status: 'completed' } }))
      .toEqual({ exitCode: 1, truncated: true });
    expect(acpToolDetails({ metadata: { exit: 0, timeout: true, signal: 'SIGTERM' } }))
      .toEqual({ exitCode: 0, timedOut: true, signal: 'SIGTERM' });
  });

  test('a generic command result carries its exit status', () => {
    expect(acpToolDetails({ exit_code: 2, timed_out: true })).toEqual({ exitCode: 2, timedOut: true });
  });

  test('opencode file metadata becomes the diff the Edit panel reads', () => {
    const details = acpToolDetails({
      metadata: { files: [{ file: 'src/a.ts', patch: '--- a/src/a.ts\n+++ b/src/a.ts\n-a\n+b' }] },
    });
    expect(details?.path).toBe('src/a.ts');
    expect(details?.diff).toContain('-a');
    expect(details?.diff).toContain('+b');
  });

  test('an explicit details bag wins over the inferred command shape', () => {
    expect(acpToolDetails({ details: { exitCode: 0 }, exit: 1 })).toEqual({ exitCode: 0 });
  });

  test('command facts nested under result still reach the panels', () => {
    expect(acpToolDetails({ result: { metadata: { exit: 4, truncated: true } } }))
      .toEqual({ exitCode: 4, truncated: true });
  });

  test('a bag with nothing recognizable yields no details', () => {
    expect(acpToolDetails({ metadata: { status: 'completed' } })).toBeUndefined();
    expect(acpToolDetails(undefined)).toBeUndefined();
  });

  test('a git_patch diff block becomes the Edit panel diff', () => {
    // Measured on codex-acp 2.12.1: the block has `changes[].path` and
    // `patch.text`, and NO `newText` — the spec-only reader skipped it.
    const patch = 'diff --git a/proof.txt b/proof.txt\n--- /dev/null\n+++ b/proof.txt\n@@ -0,0 +1 @@\n+hello\n';
    expect(acpContentDetails([{
      type: 'diff',
      changes: [{ operation: 'add', path: '/work/proof.txt' }],
      patch: { format: 'git_patch', text: patch },
      _meta: { kind: 'add' },
    }])).toEqual({ diff: patch, path: '/work/proof.txt' });
  });

  test('a spec diff block still renders through the minimal pair', () => {
    const details = acpContentDetails([{ type: 'diff', path: 'a.ts', oldText: 'a\n', newText: 'b\n' }]);
    expect(details).toMatchObject({ path: 'a.ts' });
    expect(details?.diff).toContain('-a');
    expect(details?.diff).toContain('+b');
  });

  test('target prefers locations, then the input bag', () => {
    expect(acpToolTarget([{ path: '/a' }], { path: 'b' })).toBe('/a');
    expect(acpToolTarget(undefined, { command: 'ls -la' })).toBe('ls -la');
    expect(acpToolTarget(undefined, undefined)).toBeUndefined();
  });
});
