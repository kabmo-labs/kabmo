/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The terminal buffer's two rules: replay what a late subscriber missed, and
 * never grow without bound. A terminal that replays nothing shows a blank
 * screen until the next keystroke; one that never trims is a memory leak per
 * open tab.
 */

import { describe, expect, test } from 'bun:test';

import { BACKLOG_BYTES, ShellRegistry, type ShellStream } from './shell';

class FakeStream implements ShellStream {
  written: string[] = [];
  window: { rows: number; cols: number } | null = null;
  closed = false;
  private onDataListener: ((chunk: Uint8Array) => void) | null = null;
  private onCloseListener: (() => void) | null = null;

  write(data: string): boolean {
    this.written.push(data);
    return true;
  }

  setWindow(rows: number, cols: number): void {
    this.window = { rows, cols };
  }

  close(): void {
    this.closed = true;
    this.onCloseListener?.();
  }

  onData(listener: (chunk: Uint8Array) => void): void {
    this.onDataListener = listener;
  }

  onClose(listener: () => void): void {
    this.onCloseListener = listener;
  }

  emit(bytes: Uint8Array): void {
    this.onDataListener?.(bytes);
  }
}

function encode(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

describe('ShellRegistry', () => {
  test('a late subscriber receives the scrollback, then live output', () => {
    const registry = new ShellRegistry();
    const stream = new FakeStream();
    const id = registry.open('prod', stream, () => undefined);
    stream.emit(encode('one'));
    stream.emit(encode('two'));

    const seen: string[] = [];
    const unsubscribe = registry.subscribe(id, (chunk) => seen.push(new TextDecoder().decode(chunk)), () => undefined);
    expect(seen).toEqual(['one', 'two']);

    stream.emit(encode('three'));
    expect(seen).toEqual(['one', 'two', 'three']);
    unsubscribe();
    stream.emit(encode('four'));
    expect(seen).toEqual(['one', 'two', 'three']);
  });

  test('the backlog keeps only the newest bytes', () => {
    const registry = new ShellRegistry();
    const stream = new FakeStream();
    const id = registry.open('prod', stream, () => undefined);
    const block = new Uint8Array(100 * 1024).fill(65);
    stream.emit(block);
    stream.emit(block);
    stream.emit(new Uint8Array(100 * 1024).fill(66));

    let total = 0;
    let lastByte = 0;
    registry.subscribe(
      id,
      (chunk) => {
        total += chunk.byteLength;
        lastByte = chunk[chunk.byteLength - 1] ?? lastByte;
      },
      () => undefined,
    );
    expect(total).toBeLessThanOrEqual(BACKLOG_BYTES);
    expect(lastByte).toBe(66);
  });

  test('a chunk larger than the backlog keeps its tail', () => {
    const registry = new ShellRegistry();
    const stream = new FakeStream();
    const id = registry.open('prod', stream, () => undefined);
    const huge = new Uint8Array(BACKLOG_BYTES + 1024).fill(65);
    huge[huge.length - 1] = 90;
    stream.emit(huge);

    let total = 0;
    let lastByte = 0;
    registry.subscribe(
      id,
      (chunk) => {
        total += chunk.byteLength;
        lastByte = chunk[chunk.byteLength - 1] ?? lastByte;
      },
      () => undefined,
    );
    expect(total).toBe(BACKLOG_BYTES);
    expect(lastByte).toBe(90);
  });

  test('closing notifies subscribers and releases the lease once', () => {
    const registry = new ShellRegistry();
    const stream = new FakeStream();
    let released = 0;
    const id = registry.open('prod', stream, () => {
      released += 1;
    });
    let closed = 0;
    registry.subscribe(id, () => undefined, () => {
      closed += 1;
    });
    expect(registry.close(id)).toBe(true);
    expect(stream.closed).toBe(true);
    expect(closed).toBe(1);
    expect(released).toBe(1);
    expect(registry.get(id)?.closed).toBe(true);
  });

  test('write and resize reach the channel, and a closed session refuses', () => {
    const registry = new ShellRegistry();
    const stream = new FakeStream();
    const id = registry.open('prod', stream, () => undefined);
    expect(registry.write(id, 'ls\n')).toBe(true);
    expect(stream.written).toEqual(['ls\n']);
    expect(registry.resize(id, 120, 40)).toBe(true);
    expect(stream.window).toEqual({ rows: 40, cols: 120 });
    registry.close(id);
    expect(registry.write(id, 'x')).toBe(false);
  });
});
