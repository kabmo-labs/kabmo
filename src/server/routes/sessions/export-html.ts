/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * POST /api/sessions/:sessionId/export/html — omp's own self-contained HTML
 * export, as a download.
 *
 * A live child answers `export_html` (it embeds the current system prompt and
 * tool descriptions). A session with no process is exported by the omp CLI's
 * `--export` startup path, which reads the same file. Both write into a temp
 * directory that this response removes, because the export carries raw context
 * and is not redacted by upstream.
 */

import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { json } from '@kabmo-labs/kabmo-http';
import type { LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { resolveOmpBin } from '@kabmo-labs/kabmo-omp/cli';
import { resolveSessionFileOr404 } from '@kabmo-labs/kabmo-omp/session-locator';
import { isMockMode } from '@kabmo-labs/kabmo-runtime-flags';
import { asOmpSession, getLiveSession, harnessOfSession } from '@/server/lib/omp/rpc/session-registry';

const EXPORT_TIMEOUT_MS = 120_000;

/** One temp target per request: two exports of the same session must not race
 *  each other through a shared filename. */
function tempTarget(sessionId: string): string {
  const safe = sessionId.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40) || 'session';
  return join(tmpdir(), `kabmo-export-${safe}-${crypto.randomUUID()}.html`);
}

async function exportWithCli(bin: string, sessionFile: string, target: string): Promise<void> {
  const proc = Bun.spawn([bin, '--export', sessionFile, target], {
    stdout: 'ignore',
    stderr: 'pipe',
  });
  const timer = setTimeout(() => proc.kill(), EXPORT_TIMEOUT_MS);
  try {
    const exitCode = await proc.exited;
    if (exitCode !== 0) {
      const stderr = await new Response(proc.stderr).text();
      throw new Error(stderr.trim() || `omp exited with ${exitCode}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function exportSessionHtml({ params, request }: LoaderFunctionArgs) {
  const sessionId = params.sessionId;
  if (!sessionId) return json({ error: 'Session id is required' }, { status: 400 });
  if (isMockMode()) return json({ error: 'HTML export is unavailable in mock mode' }, { status: 400 });
  const resolved = await resolveSessionFileOr404(sessionId);
  if ('response' in resolved) return resolved.response;

  const name = `omp-session-${sessionId.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40)}.html`;
  // The native shells cannot download a `blob:` URL, so the client validates
  // this route once and then hands its URL to the browser. A probe answer is
  // the validation half and skips the (possibly multi-second) export.
  if (new URL(request.url).searchParams.get('probe') === '1') {
    const live = getLiveSession(sessionId);
    if (live && harnessOfSession(live) !== 'omp-rpc') {
      return json(
        { error: 'This harness keeps its own transcript; Kabmo cannot export it as omp HTML.', code: 'export_unsupported' },
        { status: 409 },
      );
    }
    return json({ ok: true, name });
  }

  const target = tempTarget(sessionId);
  try {
    const live = getLiveSession(sessionId);
    if (live && harnessOfSession(live) !== 'omp-rpc') {
      return json(
        { error: 'This harness keeps its own transcript; Kabmo cannot export it as omp HTML.', code: 'export_unsupported' },
        { status: 409 },
      );
    }
    const omp = asOmpSession(live);
    let exported = false;
    if (omp?.isAlive()) {
      try {
        await omp.proc.sendCommand({ type: 'export_html', outputPath: target }, EXPORT_TIMEOUT_MS);
        exported = true;
      } catch {
        // Fall through to the CLI: a live child whose command loop is busy
        // still has a readable session file, and the export must not be
        // blocked by the agent's current turn.
      }
    }
    if (!exported) {
      const bin = resolveOmpBin();
      if (!bin) return json({ error: 'The omp binary could not be found.' }, { status: 503 });
      await exportWithCli(bin, resolved.filePath, target);
    }
    const html = await Bun.file(target).text();
    if (!html) return json({ error: 'The export produced no HTML.' }, { status: 500 });
    const name = `omp-session-${sessionId.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40)}.html`;
    return new Response(html, {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'content-disposition': `attachment; filename="${name}"`,
        'cache-control': 'no-store',
      },
    });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'HTML export failed' },
      { status: 500 },
    );
  } finally {
    await rm(target, { force: true }).catch(() => {});
  }
}