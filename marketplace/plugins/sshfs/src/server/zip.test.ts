/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The ZIP writer's structure: two entries, a data descriptor each, and a
 * central directory that points at the right local headers.
 *
 * A ZIP whose central offsets are wrong opens in some tools and not others —
 * which is exactly the failure a user would report as "the folder download is
 * corrupt" long after this code is forgotten.
 */

import { describe, expect, test } from 'bun:test';

import { Crc32, zipStream, type ZipSource } from './zip';

async function collect(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    parts.push(next.value);
    total += next.value.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

async function* chunksOf(text: string): AsyncIterable<Uint8Array> {
  yield new TextEncoder().encode(text);
}

async function* sources(): AsyncIterable<ZipSource> {
  yield { name: 'a.txt', chunks: chunksOf('hello') };
  yield { name: 'dir/b.txt', chunks: chunksOf('world!') };
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function text(bytes: Uint8Array, start: number, length: number): string {
  return new TextDecoder().decode(bytes.subarray(start, start + length));
}

describe('zipStream', () => {
  test('writes local headers, data descriptors and a central directory', async () => {
    const bytes = await collect(zipStream(sources()));
    const data = view(bytes);

    const eocd = bytes.byteLength - 22;
    expect(data.getUint32(eocd, true)).toBe(0x06054b50);
    expect(data.getUint16(eocd + 10, true)).toBe(2);
    const centralOffset = data.getUint32(eocd + 16, true);
    const centralSize = data.getUint32(eocd + 12, true);
    expect(centralOffset + centralSize).toBe(eocd);

    const first = centralOffset;
    expect(data.getUint32(first, true)).toBe(0x02014b50);
    const firstNameLength = data.getUint16(first + 28, true);
    expect(text(bytes, first + 46, firstNameLength)).toBe('a.txt');
    const firstLocal = data.getUint32(first + 42, true);

    const localNameLength = data.getUint16(firstLocal + 26, true);
    expect(data.getUint32(firstLocal, true)).toBe(0x04034b50);
    expect(text(bytes, firstLocal + 30, localNameLength)).toBe('a.txt');
    const dataStart = firstLocal + 30 + localNameLength;
    expect(text(bytes, dataStart, 5)).toBe('hello');

    const descriptor = dataStart + 5;
    expect(data.getUint32(descriptor, true)).toBe(0x08074b50);
    const crc = new Crc32();
    crc.update(new TextEncoder().encode('hello'));
    expect(data.getUint32(descriptor + 4, true)).toBe(crc.digest());
    expect(data.getUint32(descriptor + 8, true)).toBe(5);

    const second = first + 46 + firstNameLength;
    const secondNameLength = data.getUint16(second + 28, true);
    expect(text(bytes, second + 46, secondNameLength)).toBe('dir/b.txt');
  });

  test('an empty archive is still a valid ZIP', async () => {
    async function* none(): AsyncIterable<ZipSource> {
      return;
    }
    const bytes = await collect(zipStream(none()));
    expect(bytes.byteLength).toBe(22);
    expect(view(bytes).getUint32(0, true)).toBe(0x06054b50);
  });
});
