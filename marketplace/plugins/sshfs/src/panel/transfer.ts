/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Chunked upload: one request per 512 KiB, in order, cancellable.
 *
 * The chunk size is the protocol's, not this file's: the server refuses a
 * larger body, and a client that guessed bigger would fail the last chunk of
 * a large file instead of the first.
 */

import { UPLOAD_CHUNK_BYTES } from '../protocol';
import { uploadChunk, writeFile } from './api';

export interface UploadProgress {
  name: string;
  sent: number;
  total: number;
}

/** Send one file in order; `signal` aborts between chunks. */
export async function uploadFile(
  pluginId: string,
  mount: string,
  directory: string,
  file: File,
  signal: AbortSignal,
  onProgress: (progress: UploadProgress) => void,
): Promise<void> {
  const remotePath = directory === '' ? file.name : `${directory}/${file.name}`;
  if (file.size === 0) {
    await writeFile(pluginId, mount, remotePath, '');
    onProgress({ name: file.name, sent: 0, total: 0 });
    return;
  }

  let offset = 0;
  while (offset < file.size) {
    if (signal.aborted) throw new Error(`upload of ${file.name} was cancelled`);
    const end = Math.min(offset + UPLOAD_CHUNK_BYTES, file.size);
    const bytes = new Uint8Array(await file.slice(offset, end).arrayBuffer());
    await uploadChunk(pluginId, mount, remotePath, offset, bytes);
    offset = end;
    onProgress({ name: file.name, sent: offset, total: file.size });
  }
}

/** Send files one after another; a failure stops the batch and names the file. */
export async function uploadFiles(
  pluginId: string,
  mount: string,
  directory: string,
  files: readonly File[],
  signal: AbortSignal,
  onProgress: (progress: UploadProgress) => void,
): Promise<void> {
  for (const file of files) {
    await uploadFile(pluginId, mount, directory, file, signal, onProgress);
  }
}
