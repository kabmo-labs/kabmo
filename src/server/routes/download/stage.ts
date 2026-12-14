/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * POST /api/download — stage bytes the page owns and return the URL a native
 * shell can fetch.
 *
 * The download itself is a GET (`/api/download/:token`), so `DownloadManager`,
 * `WKDownload`, WebKitGTK and WebView2 all perform it with their own cookie
 * store. The response carries the sanitized name the shell saves under; the
 * client validates this response before handing the URL to its download anchor.
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs } from '@kabmo-labs/kabmo-http';
import {
  safeContentType,
  STAGED_DOWNLOAD_MAX_BYTES,
  writeStagedDownload,
} from '@/server/lib/download/staged.server';
import { safeDownloadFileName } from '@/server/lib/http/download-name';

export async function stageDownload({ request }: ActionFunctionArgs) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return json({ error: 'Expected a multipart download form.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof Blob)) {
    return json({ error: 'Missing the file bytes to download.' }, { status: 400 });
  }
  if (file.size > STAGED_DOWNLOAD_MAX_BYTES) {
    return json({ error: 'That file is too large to download.' }, { status: 413 });
  }

  const nameField = formData.get('name');
  const rawName =
    typeof nameField === 'string' && nameField.trim()
      ? nameField
      : typeof (file as File).name === 'string' && (file as File).name.trim()
        ? (file as File).name
        : 'download';
  const typeField = formData.get('type');
  const name = safeDownloadFileName(rawName);
  const type = safeContentType(typeof typeField === 'string' && typeField ? typeField : file.type);

  const staged = await writeStagedDownload(name, type, file);
  return json({ ok: true, url: `/api/download/${staged.token}`, name: staged.name });
}
