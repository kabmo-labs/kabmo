/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * "Dump context" for one session: a plain-text snapshot of the live prompt,
 * tool definitions and the active branch's messages.
 *
 * Two requests for the native shells' sake: a `blob:` anchor is not a download
 * there, so the probe validates and names the file, then the browser follows
 * the route's own URL.
 */

import { saveUrl } from '@/client/lib/browser/download';

export type DumpResult = { ok: true; name: string } | { ok: false; error: string };

export async function dumpSession(sessionId: string): Promise<DumpResult> {
  const base = `/api/sessions/${encodeURIComponent(sessionId)}/dump`;
  let response: Response;
  try {
    response = await fetch(`${base}?probe=1`, { headers: { accept: 'application/json' } });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Could not reach the dump route.' };
  }
  const body = (await response.json().catch(() => null)) as { ok?: boolean; name?: string; error?: string } | null;
  if (!response.ok || !body?.ok) {
    return { ok: false, error: body?.error ?? `Dump failed (HTTP ${response.status})` };
  }
  const name = body.name ?? 'kabmo-dump.txt';
  saveUrl(base, name);
  return { ok: true, name };
}