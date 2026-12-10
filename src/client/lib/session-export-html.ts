/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * "Export HTML" for one session.
 *
 * Two requests by design: the native shells download only an HTTP URL (a
 * `blob:` anchor is ignored), so the page must hand the browser the export's
 * own URL — and a URL alone cannot report a refusal. The probe validates the
 * session and returns the filename; the browser then downloads the export.
 */

import { saveUrl } from '@/client/lib/browser/download';

export type HtmlExportResult =
  | { ok: true; name: string }
  | { ok: false; error: string };

interface ProbePayload {
  ok?: boolean;
  name?: string;
  error?: string;
}

export async function exportSessionHtml(sessionId: string): Promise<HtmlExportResult> {
  const base = `/api/sessions/${encodeURIComponent(sessionId)}/export/html`;
  let response: Response;
  try {
    response = await fetch(`${base}?probe=1`, { headers: { accept: 'application/json' } });
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Could not reach the export route.',
    };
  }
  const body = (await response.json().catch(() => null)) as ProbePayload | null;
  if (!response.ok || !body?.ok) {
    return { ok: false, error: body?.error ?? `HTML export failed (HTTP ${response.status})` };
  }
  const name = body.name ?? 'omp-session.html';
  saveUrl(base, name);
  return { ok: true, name };
}