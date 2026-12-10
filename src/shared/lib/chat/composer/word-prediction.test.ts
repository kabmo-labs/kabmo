/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { absorbProvisionalSpace, canPredictWord, insertWordSuffix } from '@/shared/lib/chat/composer/word-prediction';

describe('canPredictWord', () => {
  test('asks only at the end of a line', () => {
    expect(canPredictWord('fix', 3)).toBe(true);
    expect(canPredictWord('fix\nnext', 3)).toBe(true);
    expect(canPredictWord('fix\nnext', 8)).toBe(true);
    expect(canPredictWord('fix next', 3)).toBe(false);
    expect(canPredictWord('fix\nnext', 4)).toBe(false);
  });

  test('never asks for an empty draft or an impossible cursor', () => {
    expect(canPredictWord('', 0)).toBe(false);
    expect(canPredictWord('fix', 0)).toBe(false);
    expect(canPredictWord('fix', -1)).toBe(false);
    expect(canPredictWord('fix', 4)).toBe(false);
  });
});

describe('insertWordSuffix', () => {
  test('writes at the caret and puts it after the suffix', () => {
    expect(insertWordSuffix('fix', 3, 'ing')).toEqual({ value: 'fixing', caret: 6 });
    expect(insertWordSuffix('one\ntwo', 4, 's')).toEqual({ value: 'one\nstwo', caret: 5 });
  });

  test('clamps a stale cursor to the draft', () => {
    expect(insertWordSuffix('fix', 99, 'ing')).toEqual({ value: 'fixing', caret: 6 });
    expect(insertWordSuffix('fix', -2, 'ing')).toEqual({ value: 'ingfix', caret: 3 });
  });
});

describe('absorbProvisionalSpace', () => {
  // `fixing ` accepted with Tab: the provisional space is at index 7.
  const accepted = 'fixing ';

  test('a typed space replaces the provisional one', () => {
    expect(absorbProvisionalSpace(accepted, 'fixing  ', 7)).toEqual({ value: 'fixing ', caret: 7 });
  });

  test('punctuation takes the space’s place', () => {
    expect(absorbProvisionalSpace(accepted, 'fixing .', 7)).toEqual({ value: 'fixing.', caret: 7 });
    expect(absorbProvisionalSpace(accepted, 'fixing \n', 7)).toEqual({ value: 'fixing\n', caret: 7 });
  });

  test('a letter keeps the space, and an edit elsewhere is left alone', () => {
    expect(absorbProvisionalSpace(accepted, 'fixing a', 7)).toBeNull();
    expect(absorbProvisionalSpace(accepted, 'Xfixing ', 7)).toBeNull();
    expect(absorbProvisionalSpace(accepted, 'fixing', 7)).toBeNull();
    expect(absorbProvisionalSpace('fixing', 'fixing ', 6)).toBeNull();
  });
});
