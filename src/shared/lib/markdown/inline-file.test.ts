/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Inline code that names a file, and the marker the chat timeline reads.
 *
 * Detection is the load-bearing half: a false positive opens a tab that cannot
 * read, so every rejected shape here is a bug this file prevents. The marker
 * half pins that it rewrites ONLY the chip `marked.ts` emits — a fenced block
 * that prints that markup is escaped and must survive untouched.
 */

import { describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { inlineFileCandidates, inlineFileReference, markInlineFileChips } from '@/shared/lib/markdown/inline-file';

describe('inlineFileReference', () => {
  test('a workspace path with a directory is a file', () => {
    expect(inlineFileReference('src/client/App.tsx')).toEqual({ path: 'src/client/App.tsx' });
    expect(inlineFileReference('docs/hero.png')).toEqual({ path: 'docs/hero.png' });
    expect(inlineFileReference('dev/test.php')).toEqual({ path: 'dev/test.php' });
  });

  test('a bare filename and a dot-file are files', () => {
    expect(inlineFileReference('AGENTS.md')).toEqual({ path: 'AGENTS.md' });
    expect(inlineFileReference('.gitignore')).toEqual({ path: '.gitignore' });
    expect(inlineFileReference('.env')).toEqual({ path: '.env' });
    expect(inlineFileReference('Makefile')).toEqual({ path: 'Makefile' });
    expect(inlineFileReference('bun.lock')).toEqual({ path: 'bun.lock' });
  });

  test('every file the editor has a viewer for is a file', () => {
    expect(inlineFileReference('docs/demo.mp4')).toEqual({ path: 'docs/demo.mp4' });
    expect(inlineFileReference('report.docx')).toEqual({ path: 'report.docx' });
    expect(inlineFileReference('data.xlsx')).toEqual({ path: 'data.xlsx' });
    expect(inlineFileReference('diagram.drawio')).toEqual({ path: 'diagram.drawio' });
    expect(inlineFileReference('photo.tif')).toEqual({ path: 'photo.tif' });
  });

  test('every audio container the viewer plays is a file', () => {
    for (const name of ['voice.mp3', 'clip.m4a', 'tone.aac', 'sound.wav', 'memo.ogg', 'memo.oga', 'line.opus', 'song.flac', 'rec.weba']) {
      expect(inlineFileReference(name)).toEqual({ path: name });
    }
  });

  test('`./` is stripped, because the tab resolves from the workspace root', () => {
    expect(inlineFileReference('./src/a.ts')).toEqual({ path: 'src/a.ts' });
  });

  test('the line suffixes the editor can reveal are carried', () => {
    expect(inlineFileReference('src/a.ts:42')).toEqual({ path: 'src/a.ts', line: 42 });
    expect(inlineFileReference('src/a.ts:42-50')).toEqual({ path: 'src/a.ts', line: 42 });
    expect(inlineFileReference('src/a.ts:42:7')).toEqual({ path: 'src/a.ts', line: 42 });
    expect(inlineFileReference('src/a.ts#L42-L50')).toEqual({ path: 'src/a.ts', line: 42 });
  });

  test('ordinary inline code is not a file', () => {
    const rejected = [
      'bun test',
      'state.user.id',
      'https://bun.sh/docs',
      '/Users/me/project/a.ts',
      '~/project/a.ts',
      'C:\\project\\a.ts',
      'src/',
      '*.tsx',
      'src/a.ts,',
      '../a.ts',
      'src/unknown.xyz',
      'slides.pptx',
      'archive.zip',
      'movie.webm',
      'src/foo',
      'App',
      '--config.ts',
      'src//a.ts',
      'src/a.ts#section',
      'npm:foo',
      'a?b.ts',
    ];
    for (const text of rejected) expect(inlineFileReference(text)).toBeNull();
  });
});

describe('inlineFileCandidates', () => {
  test('collects each referenced path once, with its first line', () => {
    const html = [
      '<p><code class="inline-code">src/a.ts:12</code>',
      '<code class="inline-code">src/a.ts</code>',
      '<code class="inline-code">bun test</code>',
      '<code class="inline-code">docs/hero.png</code></p>',
    ].join(' ');
    expect(inlineFileCandidates(html)).toEqual([
      { path: 'src/a.ts', line: 12 },
      { path: 'docs/hero.png' },
    ]);
  });

  test('an entity is decoded before detection', () => {
    expect(inlineFileCandidates('<code class="inline-code">a&amp;b.ts</code>')).toEqual([
      { path: 'a&b.ts' },
    ]);
  });

  test('a fenced block that prints the chip markup has no candidates', () => {
    const html = '<pre><code class="language-text">&lt;code class=&quot;inline-code&quot;&gt;src/a.ts&lt;/code&gt;</code></pre>';
    expect(inlineFileCandidates(html)).toEqual([]);
  });
});

describe('markInlineFileChips', () => {
  function chip(html: string): HTMLElement {
    const container = new Window({ url: 'http://localhost' }).document.createElement('div');
    container.innerHTML = html;
    return container as unknown as HTMLElement;
  }

  test('a verified file chip becomes a focusable button with its line', () => {
    const container = chip('<p>see <code class="inline-code">src/a.ts:12</code></p>');
    markInlineFileChips(container, new Set(['src/a.ts']));
    const span = container.querySelector<HTMLElement>('code.inline-code')!;
    expect(span.getAttribute('data-file-path')).toBe('src/a.ts');
    expect(span.getAttribute('data-file-line')).toBe('12');
    expect(span.getAttribute('role')).toBe('button');
    expect(span.getAttribute('tabindex')).toBe('0');
    expect(span.getAttribute('aria-label')).toBe('Open src/a.ts in the editor');
  });

  test('a path the workspace did not verify stays plain text', () => {
    const container = chip('<p><code class="inline-code">src/gone.ts</code></p>');
    markInlineFileChips(container, new Set(['src/a.ts']));
    const span = container.querySelector<HTMLElement>('code.inline-code')!;
    expect(span.hasAttribute('data-file-path')).toBe(false);
    expect(span.hasAttribute('role')).toBe(false);
  });

  test('a chip that was clickable loses the attributes when it no longer verifies', () => {
    const container = chip('<code class="inline-code">src/a.ts</code>');
    markInlineFileChips(container, new Set(['src/a.ts']));
    markInlineFileChips(container, new Set());
    const span = container.querySelector<HTMLElement>('code.inline-code')!;
    expect(span.hasAttribute('data-file-path')).toBe(false);
    expect(span.hasAttribute('data-file-line')).toBe(false);
    expect(span.hasAttribute('role')).toBe(false);
    expect(span.hasAttribute('tabindex')).toBe(false);
    expect(span.hasAttribute('aria-label')).toBe(false);
  });

  test('an entity in a filename is carried decoded', () => {
    const container = chip('<code class="inline-code">a&amp;b.ts</code>');
    markInlineFileChips(container, new Set(['a&b.ts']));
    expect(container.querySelector<HTMLElement>('code.inline-code')?.getAttribute('data-file-path')).toBe('a&b.ts');
  });

  test('ordinary inline code and a fence are not chips', () => {
    const container = chip(
      '<code class="inline-code">bun test</code><pre><code class="language-text">src/a.ts</code></pre>',
    );
    markInlineFileChips(container, new Set(['bun test', 'src/a.ts']));
    for (const span of container.querySelectorAll('code')) {
      expect(span.hasAttribute('data-file-path')).toBe(false);
    }
  });

  test('marking twice is the same as marking once', () => {
    const container = chip('<code class="inline-code">src/a.ts</code>');
    const verified = new Set(['src/a.ts']);
    markInlineFileChips(container, verified);
    const once = container.innerHTML;
    markInlineFileChips(container, verified);
    expect(container.innerHTML).toBe(once);
  });
});
