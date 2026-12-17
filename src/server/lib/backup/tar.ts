/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Minimal USTAR reader/writer for backup archives.
 *
 * Only regular files and directories are needed: a manifest, a SQLite snapshot
 * and optional config/data trees. Paths are validated on read so a crafted
 * archive cannot write outside the restore target.
 */
export interface TarFile {
  path: string;
  data: Uint8Array;
}

const BLOCK = 512;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function writeString(block: Uint8Array, offset: number, value: string, length: number): void {
  const bytes = encoder.encode(value);
  block.set(bytes.subarray(0, length), offset);
}

function writeOctal(block: Uint8Array, offset: number, value: number, length: number): void {
  writeString(block, offset, value.toString(8).padStart(length - 1, '0'), length - 1);
  block[offset + length - 1] = 0;
}

function splitPath(name: string): { prefix: string; name: string } | null {
  if (name.length <= 100) return { prefix: '', name };
  const slash = name.lastIndexOf('/', 155);
  if (slash <= 0 || name.length - slash - 1 > 100) return null;
  return { prefix: name.slice(0, slash), name: name.slice(slash + 1) };
}

export function createTar(files: readonly TarFile[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  for (const file of files) {
    if (file.path.includes('\0') || file.path.startsWith('/') || file.path.split('/').includes('..')) {
      throw new Error(`Refusing to archive unsafe path: ${file.path}`);
    }
    const split = splitPath(file.path);
    if (!split) throw new Error(`Archive path is too long: ${file.path}`);
    const header = new Uint8Array(BLOCK);
    writeString(header, 0, split.name, 100);
    writeOctal(header, 100, 0o644, 8);
    writeOctal(header, 108, 0, 8);
    writeOctal(header, 116, 0, 8);
    writeOctal(header, 124, file.data.byteLength, 12);
    writeOctal(header, 136, Math.floor(Date.now() / 1000), 12);
    header.fill(0x20, 148, 156);
    header[156] = 0x30;
    writeString(header, 257, 'ustar\0', 6);
    writeString(header, 263, '00', 2);
    writeString(header, 345, split.prefix, 155);
    let checksum = 0;
    for (const byte of header) checksum += byte;
    writeOctal(header, 148, checksum, 8);
    chunks.push(header);
    chunks.push(file.data);
    const remainder = file.data.byteLength % BLOCK;
    if (remainder !== 0) chunks.push(new Uint8Array(BLOCK - remainder));
  }
  chunks.push(new Uint8Array(BLOCK * 2));
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function readString(block: Uint8Array, offset: number, length: number): string {
  const slice = block.subarray(offset, offset + length);
  const end = slice.indexOf(0);
  return decoder.decode(end === -1 ? slice : slice.subarray(0, end)).trim();
}

function readOctal(block: Uint8Array, offset: number, length: number): number {
  const text = readString(block, offset, length).replace(/\0/g, '').trim();
  if (!text) return 0;
  const value = Number.parseInt(text, 8);
  return Number.isFinite(value) ? value : 0;
}

export function parseTar(bytes: Uint8Array): TarFile[] {
  const files: TarFile[] = [];
  let offset = 0;
  while (offset + BLOCK <= bytes.byteLength) {
    const header = bytes.subarray(offset, offset + BLOCK);
    if (header.every((byte) => byte === 0)) break;
    offset += BLOCK;
    const name = readString(header, 0, 100);
    const prefix = readString(header, 345, 155);
    const full = prefix ? `${prefix}/${name}` : name;
    if (!full || full.startsWith('/') || full.split('/').includes('..') || full.includes('\0')) {
      throw new Error(`Archive entry has an unsafe path: ${full}`);
    }
    const size = readOctal(header, 124, 12);
    if (size < 0 || offset + size > bytes.byteLength) throw new Error(`Archive entry ${full} is truncated.`);
    const data = bytes.slice(offset, offset + size);
    offset += Math.ceil(size / BLOCK) * BLOCK;
    const type = header[156];
    if (type === 0x30 || type === 0) files.push({ path: full, data });
  }
  return files;
}
