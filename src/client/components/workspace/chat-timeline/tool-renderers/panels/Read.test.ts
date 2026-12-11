/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Read panel's text branches: the lazy `/api/fs/read` fallback and the
 * documents it renders as prose.
 *
 * A `read` whose result carries no output falls back to fetching the path it
 * named. An omp internal URL names no file: the route refused `proc://kabmo-dev`,
 * and the panel printed `// Loaded file: proc://kabmo-dev` as if that were the
 * file's contents. A `read` of a process is answered by the `proc://` panel,
 * never by this one — but a legacy transcript can still hand it a virtual URL.
 *
 * The picture branches are `Read.image.test.ts`; both mount through
 * `read-test-util.ts`.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import {
  fetchCalls,
  installReadDom,
  mountRead,
  readTool,
  restoreReadDom,
  setNextResponse,
} from '@/client/components/workspace/chat-timeline/tool-renderers/panels/read-test-util';

beforeAll(() => {
  installReadDom();
});

afterAll(() => {
  restoreReadDom();
});

describe('Read panel — lazy fallback', () => {
  beforeEach(() => {
    setNextResponse({ ok: true, status: 200, body: { content: 'hello' } });
  });

  test('a virtual URL never reaches /api/fs/read', async () => {
    fetchCalls.length = 0;
    const el = await mountRead(readTool({ target: 'proc://kabmo-dev', input: { path: 'proc://kabmo-dev' } }));
    expect(fetchCalls).toHaveLength(0);
    expect(el.textContent ?? '').not.toContain('Loaded file');
  });

  test('a real path still lazy-loads', async () => {
    fetchCalls.length = 0;
    await mountRead(readTool({ target: 'src/x.ts', input: { path: 'src/x.ts' } }));
    expect(fetchCalls[0]).toContain('/api/fs/read?path=src%2Fx.ts');
  });

  test("a read at a git revision never lazy-loads the working tree (omp 19.5.1)", async () => {
    // The result is the REVISION's bytes. Resolving the same path against disk
    // would draw another commit's content under a header naming this one — and
    // hand it to Copy.
    fetchCalls.length = 0;
    const el = await mountRead(
      readTool({ target: 'src/x.ts', input: { path: 'src/x.ts', rev: 'HEAD~2' } })
    );
    expect(fetchCalls).toHaveLength(0);
    expect(el.textContent ?? '').toContain('src/x.ts @ HEAD~2');
  });

  test('an absolute path takes the allow-listed reference route', async () => {
    // `/api/fs/read` strips the leading `/` and resolves the rest UNDER the
    // workspace root, so an ACP `locations[].path` answered 404 even when the
    // file existed (`agy` 1.5.3 sends no tool result, so this is the only body).
    fetchCalls.length = 0;
    await mountRead(readTool({ target: '/Users/me/repo/src/x.ts', input: { Path: '/Users/me/repo/src/x.ts' } }));
    expect(fetchCalls[0]).toContain('/api/fs/read-reference?path=%2FUsers%2Fme%2Frepo%2Fsrc%2Fx.ts');
  });

  test('a refused read prints the server’s reason, never a fake body', async () => {
    // A binary or oversized file is refused by the route with its own sentence.
    // Printing `// Loaded file: <path>` described contents that were never read.
    setNextResponse({
      ok: false,
      status: 415,
      body: { error: 'This file is not text, so it cannot be shown in the editor.', kind: 'binary' },
    });
    const el = await mountRead(readTool({ target: 'archive.zip', input: { path: 'archive.zip' } }));
    const text = el.textContent ?? '';
    expect(text).toContain('not text');
    expect(text).not.toContain('Loaded file');
  });

  test('a read whose body is missing a content field is reported, not faked', async () => {
    setNextResponse({ ok: true, status: 200, body: {} });
    const el = await mountRead(readTool({ target: 'src/y.ts', input: { path: 'src/y.ts' } }));
    const text = el.textContent ?? '';
    expect(text).toContain('HTTP 200');
    expect(text).not.toContain('Loaded file');
  });
});

describe('Read panel — language and markdown', () => {
  test('an xd:// doc read renders as prose, never as code', async () => {
    // `read xd://eval/browser` is a device's docs — markdown (`# <name>`,
    // `## Schema`, a ```ts fence) behind omp's `text/plain` content type. It
    // was badged `javascript` (the language detector's default for a path with
    // no extension) and rendered as one `<pre>` of literal syntax.
    const text = '# eval — Eval\n\n- Static content? Use `read`.';
    const el = await mountRead(readTool({
      target: 'xd://eval',
      input: { path: 'xd://eval' },
      output: text.split('\n').map((row, index) => `${index + 1}|${row}`).join('\n'),
      details: {
        contentType: 'text/plain',
        totalLines: 3,
        displayContent: { text, startLine: 1, lineNumbers: [1, 2, 3] },
      },
    }));
    const rendered = el.textContent ?? '';
    expect(rendered).toContain('Markdown');
    expect(rendered).not.toContain('javascript');
    expect(rendered).not.toContain('Directory');
    // Prose, not a listing: the markdown pipeline drew it (`.prose-content`,
    // the `-` row became a list item) and the directory renderer — whose rows
    // carry folder/file glyphs — did not.
    expect(el.querySelector('.prose-content')).not.toBeNull();
    expect(el.querySelector('ul li')).not.toBeNull();
    expect(el.querySelector('svg.lucide-folder, svg.lucide-folder-open')).toBeNull();
    expect(rendered).toContain('Static content? Use read.');
  });

  test('an xd:// doc sectioned with XML wrappers renders headings, not tags', async () => {
    // omp's `xd://eval/browser` docs mark `<instruction>`, `<examples>` and
    // `<critical>` as XML wrappers rather than `##` headings. Prose escapes its
    // own HTML, so the panel printed the wrapper lines literally and every
    // section ran together as one block.
    const text = [
      'Drive real Chromium tabs.',
      '',
      '<instruction>',
      '- Static content? Use `read`.',
      '</instruction>',
      '',
      '<critical>',
      '- MUST open a tab before direct use.',
      '</critical>',
    ].join('\n');
    const el = await mountRead(readTool({
      target: 'xd://eval/browser',
      input: { path: 'xd://eval/browser' },
      output: text.split('\n').map((line, index) => `${index + 1}|${line}`).join('\n'),
      details: {
        contentType: 'text/plain',
        totalLines: 9,
        displayContent: { text, startLine: 1, lineNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
      },
    }));
    const rendered = el.textContent ?? '';
    const headings = Array.from(el.querySelectorAll('h2')).map((node) => node.textContent);
    expect(headings).toEqual(['Instruction', 'Critical']);
    expect(rendered).not.toContain('<instruction>');
    expect(rendered).not.toContain('</instruction>');
    expect(el.querySelectorAll('ul li').length).toBe(2);
  });

  test('a one-row doc read keeps its line-number gutter out of the prose', async () => {
    // omp's raw output prefixes every row with its line number, and the
    // stripper needs two numbered rows to recognise the format — so the real
    // `read xd://propose` payload (one row) rendered as the paragraph
    // `1|Write your plan's <slug> …`.
    const line = "Write your plan's <slug> as plain text to xd://propose to submit the plan for approval.";
    const el = await mountRead(readTool({
      target: 'xd://propose',
      input: { path: 'xd://propose' },
      output: `1|${line}`,
      details: {
        contentType: 'text/plain',
        totalLines: 1,
        displayContent: { text: line, startLine: 1, lineNumbers: [1] },
      },
    }));
    const rendered = el.textContent ?? '';
    expect(rendered).toContain('xd://propose');
    expect(rendered).not.toContain('1|');
  });

  test('a failed xd:// read stays a message, not a document', async () => {
    // `read xd://nope` answers "No such tool: xd://nope. Mounted devices: …",
    // which is a refusal rather than a document; it keeps the code surface.
    const el = await mountRead(readTool({
      target: 'xd://nope',
      input: { path: 'xd://nope' },
      status: 'error',
      isError: true,
      output: 'No such tool: xd://nope. Mounted devices: ast_grep, lsp.',
      details: { contentType: 'text/plain', totalLines: 1 },
    }));
    const rendered = el.textContent ?? '';
    expect(rendered).toContain('No such tool');
    expect(rendered).not.toContain('Markdown');
  });

  test('a text/markdown read renders as prose, not as a code block', async () => {
    // omp draws `contentType: text/markdown` as the document it is. The panel had
    // no markdown branch, so `# Diagnose ## Steps` came out as literal syntax.
    // omp prefixes every row with its line number (`1|# Diagnose`), and the
    // renderer must strip that gutter before the markdown parse — otherwise the
    // heading is the paragraph `1|# Diagnose`.
    const text = '# Diagnose\n\n## Steps\n\n1. Reproduce';
    const el = await mountRead(readTool({
      target: 'skill://diagnose',
      input: { path: 'skill://diagnose' },
      output: text.split('\n').map((line, index) => `${index + 1}|${line}`).join('\n'),
      details: {
        contentType: 'text/markdown',
        totalLines: 5,
        displayContent: { text, startLine: 1, lineNumbers: [1, 2, 3, 4, 5] },
      },
    }));
    const rendered = el.textContent ?? '';
    expect(rendered).toContain('Markdown');
    // A heading is drawn as a heading, not as a `1|# Diagnose` code row.
    expect(el.querySelector('h1, h2, h3')).not.toBeNull();
    expect(rendered).not.toContain('# Diagnose');
    expect(rendered).not.toContain('1|');
  });

  test('a source file still gets its language badge and code gutter', async () => {
    const el = await mountRead(readTool({
      target: 'src/x.ts',
      input: { path: 'src/x.ts' },
      output: '1|const a = 1;',
      details: { fileSize: 20, totalLines: 1, displayContent: { text: 'const a = 1;', startLine: 1, lineNumbers: [1] } },
    }));
    const text = el.textContent ?? '';
    expect(text).toContain('typescript');
    expect(text).toContain('const a = 1;');
  });

  test('a directory read draws the tree omp printed', async () => {
    // The listing lives in `ReadDirectory` (split for the file-size ceiling);
    // this pins the wiring, so a prop rename cannot silently empty the card.
    const el = await mountRead(readTool({
      target: 'src',
      input: { path: 'src' },
      output: '.\n- components/\n- index.ts',
    }));
    const text = el.textContent ?? '';
    expect(text).toContain('Directory');
    expect(text).toContain('components/');
    expect(text).toContain('index.ts');
    expect(el.querySelector('svg.lucide-folder')).not.toBeNull();
  });
});
