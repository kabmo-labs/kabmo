/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `POST /api/auth/password` — change the signed-in account's password.
 *
 * Root's password is ephemeral: the new value lives for this process and the
 * next start takes `--ui-password` again. A member's password is persisted as
 * argon2id and its session epoch advances, so every other cookie for that
 * account stops verifying while the browser that asked receives a fresh one.
 */

import { json, NO_STORE_HEADERS } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs } from '@kabmo-labs/kabmo-http';
import { methodNotAllowed, parseJsonBody } from '@/server/lib/route-adapter';
import { verifyPassword } from '@kabmo-labs/kabmo-auth/server/config';
import { authenticatedAccount, loadAuthConfig, replaceActivePassword } from '@/server/lib/auth/guard';
import { getAccount, rootAccount, setMemberPassword } from '@kabmo-labs/kabmo-auth/server/accounts';
import { issueSessionToken, isSecureRequest, readSessionCookie, sessionCookieHeader, sessionCookieName, sessionRemainingMs, SESSION_TTL_MS } from '@kabmo-labs/kabmo-auth/server/token';

/** Shortest accepted password. Below this the argon2 cost stops being the weak link. */
export const MIN_PASSWORD_LENGTH = 8;

export async function action({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST') return methodNotAllowed({ request, params });

  const config = loadAuthConfig();
  if (!config) {
    return json({ error: 'UI authentication is not enabled' }, { status: 400, headers: NO_STORE_HEADERS });
  }
  // The route is behind the gate; this fallback exists for the direct-handler
  // contract and for a caller that already proved the credential (the password
  // is re-verified below).
  const session = authenticatedAccount(request) ?? {
    id: rootAccount().id,
    name: rootAccount().name,
    role: 'root' as const,
    epoch: 0,
  };

  const parsed = await parseJsonBody<{ currentPassword?: unknown; newPassword?: unknown }>(request);
  if (!parsed.ok) {
    return json({ error: 'Invalid request body' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const currentPassword = typeof parsed.body?.currentPassword === 'string' ? parsed.body.currentPassword : '';
  const newPassword = typeof parsed.body?.newPassword === 'string' ? parsed.body.newPassword : '';
  const account = getAccount(session.id);
  if (!account) {
    return json({ error: 'Account not found' }, { status: 404, headers: NO_STORE_HEADERS });
  }
  const currentHash = account.role === 'root' ? config.passwordHash : account.passwordHash;
  if (!currentHash || !(await verifyPassword(currentPassword, currentHash))) {
    return json({ error: 'Current password is incorrect' }, { status: 401, headers: NO_STORE_HEADERS });
  }
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return json(
      { error: `New password must be at least ${MIN_PASSWORD_LENGTH} characters` },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  if (newPassword === currentPassword) {
    return json({ error: 'New password must differ from the current one' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  // Read BEFORE the change: the presented token stops verifying the moment the
  // credential key rotates, so reading afterwards downgraded a 7-day session.
  const credentialKey = account.role === 'root' ? config.credentialKey : account.credentialKey ?? '';
  const ttlMs = sessionRemainingMs(readSessionCookie(request), {
    sessionSecret: config.sessionSecret,
    credentialKey,
    ...(account.role === 'member' ? { accountId: account.id, epoch: account.sessionEpoch } : {}),
  }) ?? SESSION_TTL_MS;

  if (account.role === 'root') {
    await replaceActivePassword(newPassword);
  } else if (!(await setMemberPassword(account.id, newPassword, config.sessionSecret))) {
    return json({ error: 'Could not apply the new password' }, { status: 500, headers: NO_STORE_HEADERS });
  }

  const updated = loadAuthConfig();
  const nextAccount = getAccount(account.id);
  if (!updated || !nextAccount) {
    return json({ error: 'Could not apply the new password' }, { status: 500, headers: NO_STORE_HEADERS });
  }

  const token = issueSessionToken({
    sessionSecret: updated.sessionSecret,
    credentialKey: nextAccount.role === 'root' ? updated.credentialKey : nextAccount.credentialKey ?? '',
    ttlMs,
    ...(nextAccount.role === 'member' ? { accountId: nextAccount.id, epoch: nextAccount.sessionEpoch } : {}),
  });

  return json(
    {
      success: true,
      sessionsRevoked: true,
      persistsUntilRestart: nextAccount.role === 'root',
    },
    {
      headers: {
        ...NO_STORE_HEADERS,
        'set-cookie': sessionCookieHeader(sessionCookieName(request.headers), token, ttlMs, isSecureRequest(request)),
      },
    },
  );
}
