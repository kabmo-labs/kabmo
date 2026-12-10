/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The upload queue's React state: files in, per-file abort controllers, one
 * sequential sender per batch.
 *
 * The per-file controller is the point: cancelling one 2 GiB upload must not
 * abort the other nine, and `AbortSignal` is checked between chunks so the
 * cancel takes effect at the next 512 KiB boundary rather than after the file.
 */

import { useCallback, useRef, useState } from 'preact/hooks';
import {
  queueEntry,
  sendFile,
  uploadReducer,
  type UploadAction,
  type UploadItem,
} from './upload-queue';

export interface UploadsHandle {
  items: UploadItem[];
  enqueue: (files: readonly File[]) => Promise<void>;
  cancel: (id: string) => void;
  cancelAll: () => void;
  clearFinished: () => void;
}

export function useUploads(
  pluginId: string,
  mount: string,
  directory: string,
  onFinished: () => void,
): UploadsHandle {
  const [items, setItems] = useState<UploadItem[]>([]);
  const controllers = useRef(new Map<string, AbortController>());

  const dispatch = useCallback((action: UploadAction) => {
    setItems((current) => uploadReducer(current, action));
  }, []);

  const enqueue = useCallback(
    async (files: readonly File[]) => {
      const runs = files.map((file) => ({ file, item: queueEntry(file, directory) }));
      if (runs.length === 0) return;
      dispatch({ type: 'add', items: runs.map((run) => run.item) });
      for (const run of runs) {
        const controller = new AbortController();
        controllers.current.set(run.item.id, controller);
        try {
          await sendFile(pluginId, mount, run, controller.signal, dispatch);
        } finally {
          controllers.current.delete(run.item.id);
        }
      }
      onFinished();
    },
    [pluginId, mount, directory, dispatch, onFinished],
  );

  const cancel = useCallback((id: string) => {
    controllers.current.get(id)?.abort();
  }, []);

  const cancelAll = useCallback(() => {
    for (const controller of controllers.current.values()) controller.abort();
  }, []);

  const clearFinished = useCallback(() => dispatch({ type: 'clear-finished' }), [dispatch]);

  return { items, enqueue, cancel, cancelAll, clearFinished };
}
