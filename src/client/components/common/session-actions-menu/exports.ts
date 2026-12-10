/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The two export verbs a session row offers, and their toasts.
 *
 * Both are "validate, then hand the browser a URL" — the native shells download
 * only an HTTP URL — so the pair lives together rather than as two handlers in
 * a menu that is already the sidebar's longest component.
 */

import { useCallback } from 'preact/hooks';
import { exportSessionMarkdown } from '@/client/lib/session-export';
import { exportSessionHtml } from '@/client/lib/session-export-html';
import { dumpSession } from '@/client/lib/session-dump';

export interface SessionExportActions {
  exportMarkdown: () => void;
  exportHtml: () => void;
  dumpContext: () => void;
}

export function useSessionExports(
  sessionId: string | number | undefined,
  pushToast: (message: string, tone: 'success' | 'error' | 'warning', options?: { duration?: number }) => void,
): SessionExportActions {
  const exportMarkdown = useCallback(() => {
    if (sessionId === undefined) return;
    void exportSessionMarkdown(String(sessionId)).then((result) => {
      pushToast(
        result.ok ? `Exported ${result.name}` : result.error,
        result.ok ? 'success' : 'error',
      );
    });
  }, [sessionId, pushToast]);

  const exportHtml = useCallback(() => {
    if (sessionId === undefined) return;
    void exportSessionHtml(String(sessionId)).then((result) => {
      pushToast(
        result.ok ? `Exported ${result.name}` : result.error,
        result.ok ? 'success' : 'error',
      );
    });
  }, [sessionId, pushToast]);

  const dumpContext = useCallback(() => {
    if (sessionId === undefined) return;
    void dumpSession(String(sessionId)).then((result) => {
      pushToast(
        result.ok ? `Dumped ` : result.error,
        result.ok ? 'success' : 'error',
      );
    });
  }, [sessionId, pushToast]);

  return { exportMarkdown, exportHtml, dumpContext };
}