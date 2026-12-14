/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `/api/download` — the staged HTTP URL a native shell fetches itself.
 *
 * The shell cannot download a page-owned Blob, so the client stages its bytes
 * and hands the host the returned GET URL. These cases pin the contract that
 * makes that safe: the stage answer names a real URL, the GET carries the
 * session-authenticated bytes with an attachment filename, the URL is single
 * use, and a missing or expired token is a sentence rather than an empty file.
 */

import { afterEach, describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { stageDownload } from '@/server/routes/download/stage';
import { fetchStagedDownload } from '@/server/routes/download/fetch';
import {
  removeStagedDownload,
  stagedDownloadDir,
} from '@/server/lib/download/staged.server';

const issued: string[] = [];

afterEach(async () => {
  await Promise.all(issued.splice(0).map((token) => removeStagedDownload(token)));
});

function stageRequest(form?: FormData): Request {
  return new Request('http://localhost/api/download', { method: 'POST', body: form });
}

async function stage(name: string, type: string, body: Blob): Promise<{
  status: number;
  payload: { ok?: boolean; url?: string; name?: string; error?: string };
}> {
  const form = new FormData();
  form.append('name', name);
  form.append('type', type);
  form.append('file', body, 'upload.bin');
  const response = await stageDownload({ request: stageRequest(form) } as never);
  return { status: response.status, payload: await response.json() };
}

async function fetch(token: string): Promise<Response> {
  return fetchStagedDownload({
    params: { token },
    request: new Request(`http://localhost/api/download/${token}`),
  } as never);
}

describe('staged downloads', () => {
  test('staging returns a one-time GET URL and the GET serves the attachment', async () => {
    const staged = await stage('notes: draft?.md', 'text/markdown; charset=utf-8', new Blob(['# hi']));
    expect(staged.status).toBe(200);
    expect(staged.payload.ok).toBe(true);
    expect(staged.payload.name).toBe('notes_ draft_.md');
    expect(staged.payload.url).toMatch(/^\/api\/download\/[0-9a-f-]{36}$/);
    const token = staged.payload.url!.split('/').pop()!;
    issued.push(token);

    const response = await fetch(token);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(response.headers.get('content-disposition')).toBe('attachment; filename="notes_ draft_.md"');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('# hi');

    // Consumed: the files are gone and the same URL cannot be replayed.
    expect(await Bun.file(join(stagedDownloadDir(), token)).exists()).toBe(false);
    expect((await fetch(token)).status).toBe(410);
  });

  test('a body with no name falls back to the uploaded filename', async () => {
    const form = new FormData();
    form.append('type', 'application/pdf');
    form.append('file', new Blob(['%PDF-1.4']), 'report.pdf');
    const response = await stageDownload({ request: stageRequest(form) } as never);
    const payload = await response.json() as { ok?: boolean; url?: string; name?: string };
    expect(payload.name).toBe('report.pdf');
    issued.push(payload.url!.split('/').pop()!);
  });

  test('a request without file bytes is refused', async () => {
    const form = new FormData();
    form.append('name', 'empty.txt');
    const response = await stageDownload({ request: stageRequest(form) } as never);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Missing the file bytes to download.' });
  });

  test('an unknown or malformed token is an explanation, never bytes', async () => {
    expect((await fetch('00000000-0000-0000-0000-000000000000')).status).toBe(410);
    expect((await fetch('../../etc/passwd')).status).toBe(410);
  });
});
