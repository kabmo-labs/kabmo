import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { EditorState } from '@codemirror/state';
import { StreamLanguage } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { javascript } from '@codemirror/legacy-modes/mode/javascript';
import { hoverRangeAt, navHoverExtension } from '@/client/components/common/code-surface/symbol-hover';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let win: Window;
let host: HTMLElement;

const EXTRA_GLOBALS = ['MutationObserver', 'requestAnimationFrame', 'cancelAnimationFrame'] as const;
const native: Partial<Record<(typeof EXTRA_GLOBALS)[number], unknown>> = {};

beforeAll(() => {
  win = new Window({ url: 'http://localhost' });
  installDomGlobals(win);
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of EXTRA_GLOBALS) {
    native[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
  host = win.document.body.appendChild(win.document.createElement('div')) as unknown as HTMLElement;
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of EXTRA_GLOBALS) {
    if (native[key] === undefined) delete target[key];
    else target[key] = native[key];
  }
  restoreDomGlobals();
});

function stateOf(text: string, language?: 'javascript'): EditorState {
  return EditorState.create({
    doc: text,
    extensions: language ? [StreamLanguage.define(javascript)] : [],
  });
}

const spanOf = (text: string, needle: string, occurrence = 0) => {
  let index = -1;
  for (let i = 0; i <= occurrence; i += 1) index = text.indexOf(needle, index + 1);
  return { index, from: index, to: index + needle.length };
};

describe('hoverRangeAt', () => {
  test('it underlines the clicked segment, not the whole chain', () => {
    const text = 'const value = models.User;';
    const user = spanOf(text, 'User');
    expect(hoverRangeAt(stateOf(text), user.index, 'typescript')).toEqual({ from: user.from, to: user.to });

    const models = spanOf(text, 'models');
    expect(hoverRangeAt(stateOf(text), models.index, 'typescript')).toEqual({ from: models.from, to: models.to });
  });

  test('the last character of the word is still a hover', () => {
    const text = 'const value = models.User;';
    const user = spanOf(text, 'User');
    expect(hoverRangeAt(stateOf(text), user.to - 1, 'typescript')).toEqual({ from: user.from, to: user.to });
    // The space after the word is not.
    expect(hoverRangeAt(stateOf(text), user.to, 'typescript')).toBeNull();
  });

  test('strings and comments are not underlines', () => {
    const text = 'const a = "User"; // User\nconst b = User;';
    expect(hoverRangeAt(stateOf(text), text.indexOf('"User') + 1, 'typescript')).toBeNull();
    expect(hoverRangeAt(stateOf(text), text.indexOf('// User') + 3, 'typescript')).toBeNull();
    expect(hoverRangeAt(stateOf(text), text.lastIndexOf('User'), 'typescript')).not.toBeNull();
  });

  test('a mode names a multi-line comment the line mask cannot see', () => {
    const text = '/*\nUser\n*/\nconst a = User;';
    const inside = text.indexOf('User');
    // Without a mode the second line reads as code; with one, the tree wins.
    expect(hoverRangeAt(stateOf(text, 'javascript'), inside, 'javascript')).toBeNull();
    expect(hoverRangeAt(stateOf(text, 'javascript'), text.lastIndexOf('User'), 'javascript')).not.toBeNull();
  });

  test('whitespace, separators and numbers have no underline', () => {
    const text = 'a + b::c';
    expect(hoverRangeAt(stateOf(text), 1, 'typescript')).toBeNull();
    expect(hoverRangeAt(stateOf(text), text.indexOf('::') + 1, 'typescript')).toBeNull();
  });
});


describe('navHoverExtension', () => {
  test('a hovered identifier is underlined, and the modifier turns the cursor into a hand', () => {
    const doc = 'const value = models.User;';
    const view = new EditorView({
      parent: host,
      state: EditorState.create({ doc, extensions: [navHoverExtension('typescript')] }),
    });
    // The DOM has no layout under happy-dom, so the coordinate is answered by
    // the test: what is being pinned is the decoration and the cursor, not
    // `posAtCoords`.
    view.posAtCoords = () => doc.indexOf('User');
    view.contentDOM.dispatchEvent(new win.MouseEvent('mousemove', { bubbles: true, metaKey: true }) as unknown as Event);
    expect(view.contentDOM.style.cursor).toBe('pointer');
    expect(view.dom.querySelector('.cm-nav-hover')?.textContent).toBe('User');

    win.document.dispatchEvent(new win.KeyboardEvent('keyup', { key: 'Meta', bubbles: true }));
    expect(view.contentDOM.style.cursor).toBe('');

    view.contentDOM.dispatchEvent(new win.MouseEvent('mouseleave', { bubbles: true }) as unknown as Event);
    expect(view.dom.querySelector('.cm-nav-hover')).toBeNull();
    view.destroy();
  });

  test('a string is not underlined and never takes the hand cursor', () => {
    const doc = 'const label = "User";';
    const view = new EditorView({
      parent: host,
      state: EditorState.create({ doc, extensions: [navHoverExtension('typescript')] }),
    });
    view.posAtCoords = () => doc.indexOf('User');
    view.contentDOM.dispatchEvent(new win.MouseEvent('mousemove', { bubbles: true, metaKey: true }) as unknown as Event);
    expect(view.contentDOM.style.cursor).toBe('');
    expect(view.dom.querySelector('.cm-nav-hover')).toBeNull();
    view.destroy();
  });
});
