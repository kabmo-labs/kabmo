import { describe, expect, test } from 'bun:test';
import {
  identifierAt,
  implementationTarget,
  isMaskedOffset,
  languageSupportsImplementations,
} from '@/shared/lib/code/nav/identifier';

const at = (text: string, needle: string, delta = 0) => {
  const index = text.indexOf(needle);
  expect(index).toBeGreaterThanOrEqual(0);
  return identifierAt(text, index + delta);
};

describe('identifierAt', () => {
  test('a dotted chain carries both ends and says which was clicked', () => {
    const text = 'const user = models.User;';
    expect(at(text, 'User')).toEqual({
      name: 'User',
      chain: ['models', 'User'],
      index: 1,
      start: text.indexOf('User'),
      end: text.indexOf('User') + 4,
    });
    expect(at(text, 'models')).toEqual({
      name: 'models',
      chain: ['models', 'User'],
      index: 0,
      start: text.indexOf('models'),
      end: text.indexOf('models') + 6,
    });
  });

  test('PHP arrows and backslashes, and Rust path separators', () => {
    expect(at('        return $this->user;', 'user')).toEqual({
      name: 'user',
      chain: ['$this', 'user'],
      index: 1,
      start: 22,
      end: 26,
    });
    expect(at('new \\App\\Models\\User;', 'User')).toEqual({
      name: 'User',
      chain: ['App', 'Models', 'User'],
      index: 2,
      start: 16,
      end: 20,
    });
    expect(at('use crate::models::User;', 'User')).toEqual({
      name: 'User',
      chain: ['crate', 'models', 'User'],
      index: 2,
      start: 19,
      end: 23,
    });
  });

  test('a click one past the word still names it', () => {
    const text = 'models.User';
    expect(identifierAt(text, text.length)).toEqual({
      name: 'User',
      chain: ['models', 'User'],
      index: 1,
      start: 7,
      end: 11,
    });
  });

  test('whitespace, separators and numbers are not identifiers', () => {
    expect(identifierAt('a + b', 2)).toBeNull();
    expect(identifierAt('   ', 1)).toBeNull();
    expect(identifierAt('a::b', 1)).toBeNull();
    expect(identifierAt('123', 0)).toBeNull();
    expect(identifierAt('', 0)).toBeNull();
    expect(identifierAt('const value = 1', 0)).toBeNull();
    expect(identifierAt('obj.type', 4)).not.toBeNull();
  });

  test('a string or comment position is masked, code is not', () => {
    const ts = 'const x = "User"; // User\nconst User = 1;';
    expect(isMaskedOffset(ts, ts.indexOf('"User') + 1, 'typescript')).toBe(true);
    expect(isMaskedOffset(ts, ts.indexOf('// User') + 3, 'typescript')).toBe(true);
    expect(isMaskedOffset(ts, ts.lastIndexOf('User'), 'typescript')).toBe(false);
  });
});

describe('languageSupportsImplementations', () => {
  test('explicit syntax only, Go excluded', () => {
    expect(languageSupportsImplementations('java')).toBe(true);
    expect(languageSupportsImplementations('php')).toBe(true);
    expect(languageSupportsImplementations('rust')).toBe(true);
    expect(languageSupportsImplementations('python')).toBe(true);
    expect(languageSupportsImplementations('go')).toBe(false);
    expect(languageSupportsImplementations('markdown')).toBe(false);
  });
});


describe('implementationTarget', () => {
  test('an interface asks for itself; a method asks for its enclosing type', () => {
    expect(implementationTarget({ kind: 'interface', identifier: 'Handler', enclosing: null })).toEqual({
      name: 'Handler',
    });
    expect(implementationTarget({ kind: 'method', identifier: 'run', enclosing: 'Handler' })).toEqual({
      name: 'Handler',
      member: 'run',
    });
  });

  test('a function or a method with no known type has no target', () => {
    expect(implementationTarget({ kind: 'function', identifier: 'run', enclosing: null })).toBeNull();
    expect(implementationTarget({ kind: 'method', identifier: 'run', enclosing: null })).toBeNull();
  });
});
