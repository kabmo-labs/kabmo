/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Live terminal inventory.
 *
 * The panel persists its terminal id per Kabmo session, so a reload normally
 * reattaches to the shell it already owns. This endpoint covers the case where
 * that id is gone (cleared storage, a second browser, a new tab): the client can
 * see which shells are alive in the active scope and adopt one instead of
 * leaving it to the idle reaper.
 */

import { json, type ActionFunctionArgs, type LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { listTerminals } from '@/server/lib/terminal/liveness.server';
import { forgetTerminal } from '@/server/lib/terminal/runtime.server';
import { methodNotAllowed } from '@/server/lib/route-adapter';

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  return json({
    terminals: await listTerminals(url.searchParams.get('root'), url.searchParams.get('repo')),
  });
}

/** DELETE `?id=…` — close one tab's shell and drop its record. */
export async function action({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'DELETE') return methodNotAllowed({ request, params });
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!id) return json({ error: 'Expected ?id=' }, { status: 400 });
  forgetTerminal(id);
  return json({ ok: true, id });
}
