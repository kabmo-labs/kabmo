/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `GET /api/connect/status` — everything the Connect page draws.
 *
 * Authenticated like every other API route: the payload names the machine, its
 * addresses and its paired devices, which is reconnaissance a stranger should
 * not get for free.
 */

import { json, NO_STORE_HEADERS } from '@kabmo-labs/kabmo-http';
import { connectStatus } from '@/server/lib/connect/status.server';
import { authenticatedAccount, isAuthEnabled } from '@/server/lib/auth/guard';

export async function loader({ request }: { request: Request }) {
  const accountId = isAuthEnabled() ? authenticatedAccount(request)?.id : undefined;
  return json(await connectStatus(accountId), { headers: NO_STORE_HEADERS });
}
