/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `GET /api/auth/state` — whether a password is required, and whether THIS
 * request carries a valid session.
 *
 * Public by necessity: the client asks before it has a session, and the answer
 * is the only thing that tells it whether to render the login screen or the app.
 * It therefore reports two booleans and nothing else — no version, no hint about
 * the password, no session detail.
 */

import { json, NO_STORE_HEADERS } from '@kabmo-labs/kabmo-http';
import type { LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { loadAuthConfig, authenticatedAccount } from '@/server/lib/auth/guard';
import { publicAccounts } from '@kabmo-labs/kabmo-auth/server/accounts';

export async function loader({ request }: LoaderFunctionArgs) {
  const config = loadAuthConfig();

  if (!config) {
    return json({ required: false, authenticated: true }, { headers: NO_STORE_HEADERS });
  }

  if (authenticatedAccount(request)) {
    return json({ required: true, authenticated: true }, { headers: NO_STORE_HEADERS });
  }

  // One account needs no picker. Omitting the list also keeps the pre-account
  // response shape for every install that has never created a member.
  const accounts = publicAccounts();
  return json(
    accounts.length > 1
      ? { required: true, authenticated: false, accounts }
      : { required: true, authenticated: false },
    { headers: NO_STORE_HEADERS },
  );
}
