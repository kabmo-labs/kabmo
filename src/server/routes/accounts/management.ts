/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Account management for Settings → Accounts.
 *
 * Root administers every account; a member may read itself, rename itself and
 * change its own password. Deleting an account never deletes a workspace's
 * files: its owned rows transfer to the requested account, or unregister when
 * the caller explicitly asks for that.
 */

import { json, NO_STORE_HEADERS } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs, LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { methodNotAllowed, parseJsonBody } from '@/server/lib/route-adapter';
import { getDb } from '@/server/db.server';
import { authenticatedAccount, isAuthEnabled, loadAuthConfig } from '@/server/lib/auth/guard';
import { verifyPassword } from '@kabmo-labs/kabmo-auth/server/config';
import {
  createAccount,
  deleteAccountRow,
  getAccount,
  listAccountItems,
  renameAccount,
  setMemberPassword,
} from '@kabmo-labs/kabmo-auth/server/accounts';
import { revokeDevice } from '@/server/lib/connect/devices.server';
import { deleteWorkspaceFolder } from '@/shared/lib/workspace/project-settings';
import { emitRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';

const MIN_PASSWORD_LENGTH = 8;

function forbidden(): Response {
  return json({ error: 'Only the root account can manage other accounts' }, { status: 403, headers: NO_STORE_HEADERS });
}

function notFound(): Response {
  return json({ error: 'Account not found' }, { status: 404, headers: NO_STORE_HEADERS });
}

async function payload(currentAccountId: string, root: boolean) {
  const all = await listAccountItems();
  return {
    enabled: isAuthEnabled(),
    currentAccountId,
    accounts: root ? all : all.filter((account) => account.id === currentAccountId),
  };
}

export async function loader({ request }: LoaderFunctionArgs) {
  const session = authenticatedAccount(request);
  if (!session) return json({ error: 'UI authentication required' }, { status: 401, headers: NO_STORE_HEADERS });
  return json(await payload(session.id, session.role === 'root'), { headers: NO_STORE_HEADERS });
}

/** Move every row one account owns to another, keeping names unique in the target. */
async function transferWorkspaces(from: string, to: string): Promise<void> {
  const db = await getDb();
  const rows = await db.all<{ id: number; name: string }>(
    'SELECT id, name FROM workspace_folders WHERE owner_account_id = ? ORDER BY id ASC',
    [from],
  );
  for (const row of rows) {
    let name = row.name;
    let suffix = 2;
    while (await db.get('SELECT id FROM workspace_folders WHERE owner_account_id = ? AND lower(name) = lower(?)', [to, name])) {
      name = `${row.name}-${suffix++}`;
    }
    await db.run('UPDATE workspace_folders SET name = ?, owner_account_id = ? WHERE id = ?', [name, to, row.id]);
  }
}

export async function action({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST' && request.method !== 'PATCH' && request.method !== 'DELETE') {
    return methodNotAllowed({ request, params });
  }

  const session = authenticatedAccount(request);
  if (!session) return json({ error: 'UI authentication required' }, { status: 401, headers: NO_STORE_HEADERS });
  if (!isAuthEnabled()) {
    return json({ error: 'Accounts need --ui-password' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const accountId = params?.accountId;
  const isRoot = session.role === 'root';
  const isSelf = accountId === session.id;

  if (request.method === 'DELETE' && accountId) {
    if (!isRoot) return forbidden();
    if (accountId === 'root' || !getAccount(accountId)) return notFound();
    const body = (await request.json().catch(() => null)) as { transferTo?: unknown; deleteWorkspaces?: unknown } | null;
    const target = typeof body?.transferTo === 'string' ? body.transferTo : 'root';
    if (!getAccount(target) || target === accountId) {
      return json({ error: 'Choose another account to receive the workspaces' }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const db = await getDb();
    if (body?.deleteWorkspaces === true) {
      const owned = await db.all<{ id: number }>('SELECT id FROM workspace_folders WHERE owner_account_id = ?', [accountId]);
      for (const row of owned) await deleteWorkspaceFolder(db, String(row.id));
    } else {
      await transferWorkspaces(accountId, target);
    }
    const devices = await db.all<{ id: string }>('SELECT id FROM paired_devices WHERE account_id = ?', [accountId]);
    for (const device of devices) await revokeDevice(device.id);
    await deleteAccountRow(accountId);
    emitRealtimeSignal('sidebar-structure');
    return json({ success: true, ...(await payload(session.id, true)) }, { headers: NO_STORE_HEADERS });
  }

  if (request.method === 'PATCH' && accountId) {
    if (!isRoot && !isSelf) return forbidden();
    const body = await parseJsonBody<{ name?: unknown }>(request);
    if (!body.ok) return json({ error: 'Invalid request body' }, { status: 400, headers: NO_STORE_HEADERS });
    const result = await renameAccount(accountId, body.body.name);
    if (!result.ok) return json({ error: result.error, code: result.code }, { status: 400, headers: NO_STORE_HEADERS });
    return json({ success: true, account: result.value }, { headers: NO_STORE_HEADERS });
  }

  if (request.method === 'POST' && accountId) {
    if (!isRoot && !isSelf) return forbidden();
    if (accountId === 'root') {
      return json(
        { error: 'The root password comes from --ui-password; change it from your account page for this run.' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const body = await parseJsonBody<{ currentPassword?: unknown; newPassword?: unknown }>(request);
    if (!body.ok) return json({ error: 'Invalid request body' }, { status: 400, headers: NO_STORE_HEADERS });
    const config = loadAuthConfig();
    if (!config) return json({ error: 'UI authentication is not enabled' }, { status: 400, headers: NO_STORE_HEADERS });
    const target = getAccount(accountId);
    if (!target) return notFound();
    if (!isRoot) {
      const current = typeof body.body.currentPassword === 'string' ? body.body.currentPassword : '';
      if (!target.passwordHash || !(await verifyPassword(current, target.passwordHash))) {
        return json({ error: 'Current password is incorrect' }, { status: 401, headers: NO_STORE_HEADERS });
      }
    }
    const newPassword = typeof body.body.newPassword === 'string' ? body.body.newPassword : '';
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return json(
        { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    if (!(await setMemberPassword(accountId, newPassword, config.sessionSecret))) return notFound();
    return json({ success: true }, { headers: NO_STORE_HEADERS });
  }

  if (request.method !== 'POST') return methodNotAllowed({ request, params });
  if (!isRoot) return forbidden();
  const body = await parseJsonBody<{ name?: unknown; password?: unknown }>(request);
  if (!body.ok) return json({ error: 'Invalid request body' }, { status: 400, headers: NO_STORE_HEADERS });
  const config = loadAuthConfig();
  if (!config) return json({ error: 'UI authentication is not enabled' }, { status: 400, headers: NO_STORE_HEADERS });
  const result = await createAccount({
    name: body.body.name,
    password: body.body.password,
    sessionSecret: config.sessionSecret,
    minPasswordLength: MIN_PASSWORD_LENGTH,
  });
  if (!result.ok) return json({ error: result.error, code: result.code }, { status: 400, headers: NO_STORE_HEADERS });
  return json({ success: true, account: result.value }, { status: 201, headers: NO_STORE_HEADERS });
}
