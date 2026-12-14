/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * GET /api/download/:token — one staged download as an attachment.
 *
 * Streaming the file while deleting it on end/cancel keeps a large buffer out
 * of the request handler and makes the URL single-use. An expired or unknown
 * token is a sentence, never an empty file that looks like a successful save.
 */

import type { LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { downloadDisposition } from '@/server/lib/http/download-name';
import { readStagedDownload, removeStagedDownload } from '@/server/lib/download/staged.server';

function expiredResponse(): Response {
  return new Response('This download has expired. Ask Kabmo to download it again.', {
    status: 410,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function fetchStagedDownload({ params }: LoaderFunctionArgs) {
  const token = params.token ?? '';
  const staged = await readStagedDownload(token);
  if (!staged) return expiredResponse();

  const reader = Bun.file(staged.filePath).stream().getReader();
  let cleaned = false;
  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    await removeStagedDownload(staged.token);
  };

  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const chunk = await reader.read();
        if (chunk.done) {
          await cleanup();
          controller.close();
          return;
        }
        controller.enqueue(chunk.value);
      } catch (error) {
        await cleanup();
        controller.error(error);
      }
    },
    async cancel(reason) {
      await reader.cancel(reason).catch(() => {});
      await cleanup();
    },
  });

  return new Response(body, {
    status: 200,
    headers: {
      'content-type': staged.type,
      'content-length': String(staged.size),
      'content-disposition': downloadDisposition(staged.name, 'attachment'),
      'cache-control': 'no-store',
    },
  });
}
