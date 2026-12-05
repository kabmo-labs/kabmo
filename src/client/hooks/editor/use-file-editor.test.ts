/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `useFileEditor` revalidation contract: the read side — a re-read that lands
 * mid-typing must not replace the buffer, `loaded` must mean "real bytes are on
 * screen", and the file's own line ending must survive a write.
 *
 * The WRITE side (the debounced autosave, the explicit Save, and the deleted
 * file that stands both down) lives in `use-file-editor-writes.test.ts`; both
 * files share the mount in `@/test-support/file-editor.test-util`.
 */

import { describe, expect, test } from 'bun:test';
import {
  DISK,
  createEditorHarness,
  freshState,
  stubFetch,
  stubHash,
} from '@/test-support/file-editor.test-util';

const editor = createEditorHarness();

describe('useFileEditor revalidation', () => {
  test('reset re-reads from disk without blanking the open file', async () => {
    const state = freshState();
    stubFetch(state);
    await editor.mount();
    expect(editor.mounted?.content).toBe(DISK);

    // The refresh a landed write triggers, with newer bytes now on disk.
    state.body = `${DISK}const c = 3;\n`;
    await editor.run(() => editor.mounted?.reset());
    await editor.settle();

    expect(state.reads).toBe(2);
    expect(editor.mounted?.content).toBe(state.body);
  });

  test('a read that lands mid-typing does not replace the buffer', async () => {
    const state = freshState();
    stubFetch(state);
    await editor.mount();

    await editor.run(() => {
      editor.mounted?.onChange('edited by hand');
      editor.mounted?.reset();
    });
    await editor.settle();

    expect(state.reads).toBe(2);
    expect(editor.mounted?.content).toBe('edited by hand');
  });

  // A consumer that must act only on real bytes (the search-reveal hand-off)
  // cannot use `isLoading` as its gate: it starts `false` on the first render,
  // so a request served then would match against an EMPTY buffer. `loaded` is
  // the honest signal, and these two assertions pin both ends of it.
  test('loaded is false until the bytes arrive, then true', async () => {
    const state = freshState();
    stubFetch(state);
    // A read that resolves only when the test lets it, so the pre-arrival
    // render is observable.
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      await gate;
      return realFetch(input, init);
    }) as typeof fetch;

    await editor.mount();
    expect(editor.mounted?.isLoading).toBe(true);
    // The reload glyph is about RE-reads; the opening read is already reported
    // by `isLoading`, so both must not spin it.
    expect(editor.mounted?.isReading).toBe(false);
    expect(editor.mounted?.loaded).toBe(false);

    release();
    await editor.settle();

    expect(editor.mounted?.loaded).toBe(true);
    expect(editor.mounted?.content).toBe(DISK);
  });

  // The manual "Reload from disk" re-reads content that is already on screen,
  // where `isLoading` deliberately stays false (a spinner over live content is
  // the bug it prevents) — so the toolbar's reload glyph had nothing to spin
  // for. `isReading` is that signal, and only for a re-read.
  test('a re-read reports isReading and never isLoading', async () => {
    const state = freshState();
    stubFetch(state);
    await editor.mount();
    expect(editor.mounted?.isReading).toBe(false);

    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      await gate;
      return realFetch(input, init);
    }) as typeof fetch;

    await editor.run(() => editor.mounted?.reset());
    expect(editor.mounted?.isReading).toBe(true);
    expect(editor.mounted?.isLoading).toBe(false);

    release();
    await editor.settle();
    expect(editor.mounted?.isReading).toBe(false);
  });

  // A textarea's API value drops every CR, so a CRLF file reaches the buffer as
  // LF — and multipart/form-data turns a bare LF back into CRLF, so the payload
  // cannot carry the ending. The file's own ending therefore travels as its own
  // field, and losing it rewrote every line of the file on a one-character edit.
  test('a CRLF file is saved as CRLF after an edit', async () => {
    const state = freshState('const a = 1;\r\nconst b = 2;\r\n');
    stubFetch(state);
    await editor.mount();

    expect(editor.mounted?.content).toBe('const a = 1;\nconst b = 2;\n');

    editor.mounted?.onChange('const a = 1;\nconst c = 3;\n');
    await editor.settle();
    editor.mounted?.saveNow();
    await editor.settle();

    expect(state.writes).toBe(1);
    expect(state.body).toBe('const a = 1;\nconst c = 3;\n');
    expect(state.sentEol).toBe('crlf');
  });

  test('an LF file is saved as LF', async () => {
    const state = freshState();
    stubFetch(state);
    await editor.mount();

    editor.mounted?.onChange('const a = 1;\n');
    await editor.settle();
    editor.mounted?.saveNow();
    await editor.settle();

    expect(state.body).toBe('const a = 1;\n');
    expect(state.sentEol).toBe('lf');
  });
});

describe('useFileEditor auto-refresh', () => {
  /**
   * Ask the watcher now, the way coming back to the window does.
   *
   * The probe is a promise, so the whole turn runs inside `act` (`runAsync`): a
   * verdict delivered outside it updates state without committing the effects,
   * and the re-read under test is an effect.
   */
  async function focusWindow() {
    await editor.runAsync(async () => {
      window.dispatchEvent(new Event('focus'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  test('a file changed from outside replaces a CLEAN buffer', async () => {
    const state = freshState();
    stubFetch(state);
    await editor.mount();
    expect(editor.mounted?.content).toBe(DISK);

    // Another process (an agent's tool call, `git checkout`) rewrote the file.
    state.body = `${DISK}const c = 3;\n`;
    await focusWindow();

    expect(editor.mounted?.content).toBe(state.body);
    expect(editor.mounted?.isDirty).toBe(false);
  });

  test('a file rewritten with the SAME bytes does not touch the buffer', async () => {
    const state = freshState();
    stubFetch(state);
    await editor.mount();
    const readsAfterMount = state.reads;

    // A `touch`, a formatter that changed nothing, a checkout of the revision
    // already open: the mtime moved, the bytes did not.
    await focusWindow();

    expect(state.reads).toBe(readsAfterMount);
    expect(editor.mounted?.content).toBe(DISK);
  });

  test('a DIRTY buffer is never replaced — the panel is told instead', async () => {
    const state = freshState();
    stubFetch(state);
    await editor.mount();

    editor.mounted?.onChange('my own edit');
    await editor.settle();

    state.body = `${DISK}const c = 3;\n`;
    await focusWindow();

    expect(editor.mounted?.content).toBe('my own edit');
    expect(editor.mounted?.isDirty).toBe(true);
    // The panel is told, so the external-change strip can offer the two answers.
    expect(editor.mounted?.diskChange?.hash).toBe(stubHash(state.body));
  });

  test('reloadFromDisk re-reads a clean buffer on demand', async () => {
    const state = freshState();
    stubFetch(state);
    await editor.mount();
    const readsAfterMount = state.reads;

    state.body = `${DISK}const c = 3;\n`;
    await editor.run(() => editor.mounted?.reloadFromDisk());
    await editor.settle();

    expect(state.reads).toBe(readsAfterMount + 1);
    expect(editor.mounted?.content).toBe(state.body);
  });

  test('reloadFromDisk discards a dirty buffer', async () => {
    const state = freshState();
    stubFetch(state);
    await editor.mount();

    editor.mounted?.onChange('my own edit');
    await editor.settle();
    await editor.run(() => editor.mounted?.reloadFromDisk());
    await editor.settle();

    expect(editor.mounted?.content).toBe(DISK);
    expect(editor.mounted?.isDirty).toBe(false);
  });
});

describe('useFileEditor unsupported files', () => {
  test('a kind refusal reports the server sentence as unsupported', async () => {
    const state = freshState();
    state.readRefusal = { status: 415, error: 'This file is not text, so it cannot be shown in the editor.', kind: 'binary' };
    stubFetch(state);
    await editor.mount();

    // Both flags are set: `loadError` is the ONE gate the write path consults
    // (a refused read leaves an empty buffer, so Save must stay disabled), and
    // `unsupported` is what lets the surface say WHY without blaming the read.
    expect(editor.mounted?.unsupported).toContain('not text');
    expect(editor.mounted?.loadError).toContain('not text');
  });

  test('an oversized refusal carries the size wording', async () => {
    const state = freshState();
    state.readRefusal = { status: 415, error: 'This file is 9.00 MB — larger than the 5.00 MB the editor opens.', kind: 'too-large' };
    stubFetch(state);
    await editor.mount();

    expect(editor.mounted?.unsupported).toContain('9.00 MB');
  });

  test('a transport failure is a loadError and NOT unsupported', async () => {
    const state = freshState();
    // A 500 with no kind: something went wrong, which is not a property of the
    // file. The pane must word it as a failed read, not as an unopenable file.
    state.readRefusal = { status: 500, error: 'boom' };
    stubFetch(state);
    await editor.mount();

    expect(editor.mounted?.loadError).toBe('boom');
    expect(editor.mounted?.unsupported).toBeNull();
  });

  test('a refusal still disables the write path', async () => {
    const state = freshState();
    state.readRefusal = { status: 415, error: 'This file is not text.', kind: 'binary' };
    stubFetch(state);
    await editor.mount();
    await editor.run(() => editor.mounted?.saveNow());
    await editor.settle();

    // The buffer is empty after a refused read, so a Save would write that
    // emptiness over the real file. Zero writes is the whole point of keeping
    // the refusal on `loadError`.
    expect(state.writes).toBe(0);
  });
});

describe('useFileEditor image cache-bust', () => {
  const IMAGE = { id: 'pic', name: 'pic.png', path: 'pic.png' };

  // A browser keys a decoded <img> on its URL and reuses that frame for an
  // identical one even under `no-store` (measured in Chromium). So an image
  // that is re-opened, or switched away from and back to, must not reuse the
  // URL from its previous activation.
  test('re-opening the same image yields a new URL', async () => {
    await editor.mount(IMAGE);
    const first = editor.mounted?.imageUrl;
    await editor.mount(IMAGE);
    const second = editor.mounted?.imageUrl;

    expect(first).toContain('/api/fs/raw');
    expect(first).toContain('path=pic.png');
    expect(second).not.toBe(first);
  });

  test('switching away and back to an image yields a new URL', async () => {
    const other = { id: 'notes', name: 'notes.md', path: 'notes.md' };
    const state = freshState();
    stubFetch(state);
    await editor.mount(IMAGE);
    const first = editor.mounted?.imageUrl;

    await editor.update(other);
    await editor.update(IMAGE);
    const second = editor.mounted?.imageUrl;

    expect(second).toContain('path=pic.png');
    expect(second).not.toBe(first);
  });
});
