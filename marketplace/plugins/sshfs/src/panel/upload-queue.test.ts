/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The queue's rules: one failure does not stop the batch, progress moves a
 * queued file to sending, and "clear finished" keeps what is still running.
 */

import { describe, expect, test } from 'bun:test';

import { queueEntry, queueSummary, uploadReducer, type UploadItem } from './upload-queue';

function item(id: string, overrides: Partial<UploadItem> = {}): UploadItem {
  return { id, name: `${id}.txt`, path: `${id}.txt`, size: 10, sent: 0, status: 'queued', error: null, ...overrides };
}

describe('uploadReducer', () => {
  test('add appends in order', () => {
    const state = uploadReducer([], { type: 'add', items: [item('a'), item('b')] });
    expect(state.map((entry) => entry.id)).toEqual(['a', 'b']);
  });

  test('progress moves a queued file to sending and records the byte count', () => {
    const state = uploadReducer([item('a')], { type: 'progress', id: 'a', sent: 5 });
    expect(state[0]?.status).toBe('sending');
    expect(state[0]?.sent).toBe(5);
  });

  test('a failure keeps its reason and leaves the other rows alone', () => {
    const state = uploadReducer([item('a'), item('b')], { type: 'status', id: 'a', status: 'failed', error: 'denied' });
    expect(state[0]).toMatchObject({ status: 'failed', error: 'denied' });
    expect(state[1]?.status).toBe('queued');
  });

  test('clear-finished keeps the queued and sending rows', () => {
    const start = [item('a', { status: 'done' }), item('b'), item('c', { status: 'sending' }), item('d', { status: 'failed' })];
    const state = uploadReducer(start, { type: 'clear-finished' });
    expect(state.map((entry) => entry.id)).toEqual(['b', 'c']);
  });

  test('an unknown id changes nothing', () => {
    const start = [item('a')];
    expect(uploadReducer(start, { type: 'progress', id: 'zzz', sent: 3 })).toEqual(start);
  });
});

describe('queueSummary', () => {
  test('counts what is running, failed and finished', () => {
    const summary = queueSummary([
      item('a', { status: 'sending' }),
      item('b', { status: 'queued' }),
      item('c', { status: 'failed' }),
      item('d', { status: 'done' }),
    ]);
    expect(summary).toEqual({ active: 2, failed: 1, done: 1 });
  });
});

describe('queueEntry', () => {
  test('names the destination from the folder', () => {
    const file = new File(['abc'], 'a.txt');
    expect(queueEntry(file, 'src').path).toBe('src/a.txt');
    expect(queueEntry(file, '').path).toBe('a.txt');
  });

  test('every entry gets its own id', () => {
    const file = new File(['abc'], 'a.txt');
    expect(queueEntry(file, '').id).not.toBe(queueEntry(file, '').id);
  });
});
