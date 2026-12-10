/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A store-only ZIP writer that streams.
 *
 * A folder download cannot be buffered: the remote tree may be gigabytes, and
 * building it in memory was the reason the first draft of this feature was not
 * shippable. So each entry is written as it is read, with a data descriptor —
 * the CRC and sizes come AFTER the data, which is exactly what that structure
 * exists for — and the central directory is assembled from entry metadata
 * only.
 *
 * Compression is deliberately `store` (method 0): deflate over SFTP would cost
 * CPU on the Kabmo host for a transfer that is already limited by the network,
 * and a ZIP that an unzip tool can read is the requirement.
 */

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_SIGNATURE = 0x06054b50;
const DATA_DESCRIPTOR_SIGNATURE = 0x08074b50;

/** Bit 3: sizes and CRC follow the data; bit 11: names are UTF-8. */
const FLAGS = 0x0008 | 0x0800;
const METHOD_STORE = 0;
const VERSION = 20;

const U32_MAX = 0xffffffff;
const U16_MAX = 0xffff;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

/** Incremental CRC-32, the value a ZIP entry's header carries. */
export class Crc32 {
  private value = 0xffffffff;

  update(bytes: Uint8Array): void {
    for (let index = 0; index < bytes.length; index += 1) {
      this.value = (this.value >>> 8) ^ (CRC_TABLE[(this.value ^ bytes[index]) & 0xff] ?? 0);
    }
  }

  digest(): number {
    return (this.value ^ 0xffffffff) >>> 0;
  }
}

export interface ZipSource {
  /** The entry's path inside the archive, `/`-separated. */
  name: string;
  chunks: AsyncIterable<Uint8Array>;
}

function localHeader(name: Uint8Array): Uint8Array {
  const out = new Uint8Array(30 + name.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, LOCAL_SIGNATURE, true);
  view.setUint16(4, VERSION, true);
  view.setUint16(6, FLAGS, true);
  view.setUint16(8, METHOD_STORE, true);
  view.setUint16(10, 0, true); // time
  view.setUint16(12, 0x0021, true); // 1980-01-01
  view.setUint32(14, 0, true); // crc — in the descriptor
  view.setUint32(18, 0, true);
  view.setUint32(22, 0, true);
  view.setUint16(26, name.length, true);
  view.setUint16(28, 0, true);
  out.set(name, 30);
  return out;
}

function dataDescriptor(crc: number, size: number): Uint8Array {
  const out = new Uint8Array(16);
  const view = new DataView(out.buffer);
  view.setUint32(0, DATA_DESCRIPTOR_SIGNATURE, true);
  view.setUint32(4, crc, true);
  view.setUint32(8, size, true);
  view.setUint32(12, size, true);
  return out;
}

function centralHeader(name: Uint8Array, crc: number, size: number, offset: number): Uint8Array {
  const out = new Uint8Array(46 + name.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, CENTRAL_SIGNATURE, true);
  view.setUint16(4, VERSION, true);
  view.setUint16(6, VERSION, true);
  view.setUint16(8, FLAGS, true);
  view.setUint16(10, METHOD_STORE, true);
  view.setUint16(12, 0, true);
  view.setUint16(14, 0x0021, true);
  view.setUint32(16, crc, true);
  view.setUint32(20, size, true);
  view.setUint32(24, size, true);
  view.setUint16(28, name.length, true);
  view.setUint16(30, 0, true);
  view.setUint16(32, 0, true);
  view.setUint16(34, 0, true);
  view.setUint16(36, 0, true);
  view.setUint32(38, 0, true);
  view.setUint32(42, offset, true);
  out.set(name, 46);
  return out;
}

function endOfCentralDirectory(count: number, size: number, offset: number): Uint8Array {
  const out = new Uint8Array(22);
  const view = new DataView(out.buffer);
  view.setUint32(0, EOCD_SIGNATURE, true);
  view.setUint16(4, 0, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, count, true);
  view.setUint16(10, count, true);
  view.setUint32(12, size, true);
  view.setUint32(16, offset, true);
  view.setUint16(20, 0, true);
  return out;
}

/** The archive as a stream; each entry is read only when its turn arrives. */
export function zipStream(sources: AsyncIterable<ZipSource>): ReadableStream<Uint8Array> {
  const iterator = buildArchive(sources);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await iterator.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel() {
      await iterator.return(undefined);
    },
  });
}

async function* buildArchive(sources: AsyncIterable<ZipSource>): AsyncGenerator<Uint8Array> {
  const central: Uint8Array[] = [];
  let offset = 0;

  for await (const source of sources) {
    const nameBytes = new TextEncoder().encode(source.name);
    if (nameBytes.length > U16_MAX) throw new Error(`${source.name}: path is too long for a ZIP archive`);
    const start = offset;
    const header = localHeader(nameBytes);
    yield header;
    offset += header.length;

    const crc = new Crc32();
    let size = 0;
    for await (const chunk of source.chunks) {
      crc.update(chunk);
      size += chunk.byteLength;
      if (size > U32_MAX) throw new Error(`${source.name}: ZIP archives are limited to 4 GiB per file`);
      yield chunk;
      offset += chunk.byteLength;
    }
    const descriptor = dataDescriptor(crc.digest(), size);
    yield descriptor;
    offset += descriptor.length;
    central.push(centralHeader(nameBytes, crc.digest(), size, start));
    if (central.length > U16_MAX) throw new Error('a folder download is limited to 65535 entries');
  }

  const centralStart = offset;
  let centralSize = 0;
  for (const record of central) {
    yield record;
    centralSize += record.length;
  }
  yield endOfCentralDirectory(central.length, centralSize, centralStart);
}
