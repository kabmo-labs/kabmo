/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The upload queue: several files, per-file progress, cancel one or cancel all.
 *
 * The queue is a reducer so its rules are testable without a browser: a file
 * enters as `queued`, becomes `sending` when its turn arrives, and ends
 * `done`, `failed` (with the reason) or `cancelled`. One failure does not stop
 * the batch — a reader uploading ten files should not lose the nine that were
 * fine because the tenth hit a permission error.
 */

import { UPLOAD_CHUNK_BYTES } from '../protocol';
import { uploadChunk, writeFile } from './api';

export type UploadStatus = 'queued' | 'sending' | 'done' | 'failed' | 'cancelled';

export interface UploadItem {
  id: string;
  name: string;
  /** The mount-relative destination. */
  path: string;
  size: number;
  sent: number;
  status: UploadStatus;
  error: string | null;
}

export type UploadAction =
  | { type: 'add'; items: UploadItem[] }
  | { type: 'progress'; id: string; sent: number }
  | { type: 'status'; id: string; status: UploadStatus; error?: string }
  | { type: 'clear-finished' };

export function uploadReducer(state: UploadItem[], action: UploadAction): UploadItem[] {
  switch (action.type) {
    case 'add':
      return [...state, ...action.items];
    case 'progress':
      return state.map((item) =>
        item.id === action.id ? { ...item, sent: action.sent, status: item.status === 'queued' ? 'sending' : item.status } : item,
      );
    case 'status':
      return state.map((item) =>
        item.id === action.id ? { ...item, status: action.status, error: action.error ?? null } : item,
      );
    case 'clear-finished':
      return state.filter((item) => item.status === 'queued' || item.status === 'sending');
    default:
      return state;
  }
}

/** The queue's own summary, for a header count. */
export function queueSummary(items: readonly UploadItem[]): { active: number; failed: number; done: number } {
  return {
    active: items.filter((item) => item.status === 'queued' || item.status === 'sending').length,
    failed: items.filter((item) => item.status === 'failed').length,
    done: items.filter((item) => item.status === 'done').length,
  };
}

let counter = 0;

export function queueEntry(file: File, directory: string): UploadItem {
  counter += 1;
  return {
    id: `u${counter}`,
    name: file.name,
    path: directory === '' ? file.name : `${directory}/${file.name}`,
    size: file.size,
    sent: 0,
    status: 'queued',
    error: null,
  };
}

export interface UploadRun {
  item: UploadItem;
  file: File;
}

/**
 * Send one queued file, reporting progress. A cancellation is a status, not a
 * thrown error, so the caller's loop can decide whether to continue.
 */
export async function sendFile(
  pluginId: string,
  mount: string,
  run: UploadRun,
  signal: AbortSignal,
  dispatch: (action: UploadAction) => void,
): Promise<void> {
  const { item, file } = run;
  if (signal.aborted) {
    dispatch({ type: 'status', id: item.id, status: 'cancelled' });
    return;
  }
  dispatch({ type: 'status', id: item.id, status: 'sending' });
  try {
    if (file.size === 0) {
      await writeFile(pluginId, mount, item.path, '');
      dispatch({ type: 'progress', id: item.id, sent: 0 });
      dispatch({ type: 'status', id: item.id, status: 'done' });
      return;
    }
    let offset = 0;
    while (offset < file.size) {
      if (signal.aborted) {
        dispatch({ type: 'status', id: item.id, status: 'cancelled' });
        return;
      }
      const end = Math.min(offset + UPLOAD_CHUNK_BYTES, file.size);
      const bytes = new Uint8Array(await file.slice(offset, end).arrayBuffer());
      await uploadChunk(pluginId, mount, item.path, offset, bytes);
      offset = end;
      dispatch({ type: 'progress', id: item.id, sent: offset });
    }
    dispatch({ type: 'status', id: item.id, status: 'done' });
  } catch (error) {
    dispatch({
      type: 'status',
      id: item.id,
      status: 'failed',
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
