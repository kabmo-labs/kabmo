/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The UI-auth gate: one `onBeforeHandle` in front of every route.
 *
 * Registered on the root Elysia instance BEFORE `routes/index.ts` is mounted,
 * which is what makes it cover the whole surface at once — REST handlers, the
 * SSE streams, and the `.ws()` routes a domain plugin registers internally.
 * (Verified against Elysia 1.4.30: a hook added after `.use()` never runs, and a
 * hook added before it runs for the child's own `ws` `beforeHandle` too.)
 *
 * Two paths cannot be covered from here and are handled elsewhere:
 *
 * - `/_shell` lives in `Bun.serve`'s own routing table rather than Elysia's, so
 *   no hook sees it. It is left reachable deliberately: it serves the page
 *   skeleton and, measured, carries no bootstrap payload — the settings map is
 *   injected by the SSR route, which is gated. The route exists in development
 *   only; production reads the built shell from disk.
 * - Static assets are exempt by necessity: the login page is the app shell, so
 *   its bundle, stylesheet and fonts must load before any credential exists.
 *
 * The config is read once and cached. A password change goes through
 * `POST /api/auth/password`, which invalidates the cache — so a change takes
 * effect on the next request without a restart.
 */

import { hashPassword, deriveCredentialKey, readSessionSecret, writeSessionSecret, type ActiveAuthConfig } from '@kabmo-labs/kabmo-auth/server/config';
import { readSessionAccount, readSessionCookie, verifySessionToken } from '@kabmo-labs/kabmo-auth/server/token';
import { getAccount, rootAccount, type AccountRecord } from '@kabmo-labs/kabmo-auth/server/accounts';
import { agentGate } from '@/server/lib/auth/agent-gate.server';
import { bearerToken } from '@kabmo-labs/kabmo-session/relations/agent-token.server';
import { markDeviceConnected, verifyDeviceAccount, readDeviceCookie } from '@/server/lib/connect/devices.server';
import { rememberClientAddress } from '@kabmo-labs/kabmo-auth/server/client-address';
import { workspaceGate } from '@/server/lib/auth/workspace-gate.server';
import { authorizeApiToken, verifyApiToken } from '@/server/lib/automation/tokens.server';
import { isPublicPath, LOGIN_PATH } from '@kabmo-labs/kabmo-auth/server/public-paths';

export { isPublicPath } from '@kabmo-labs/kabmo-auth/server/public-paths';
import type { CredentialHandover } from '@/shared/lib/auth/handover';
import type { AccountRole } from '@kabmo-labs/kabmo-auth/account';

/**
 * The auth state of this process, or null when authentication is off.
 *
 * A module-level slot, populated ONCE by `initAuth()` before the listener opens.
 * There is nothing to re-read per request, and nothing on disk that could turn
 * authentication on behind the operator's back — which is the whole point of the
 * design. `initAuth` is the only writer.
 */
let active: ActiveAuthConfig | null = null;

/**
 * arm authentication for this process from a password supplied on the command
 * line or in the environment. Call once, before the listener opens.
 *
 * Returns a description of the outcome for the boot banner. The hash is computed
 * here and never leaves the process; only the session secret is persisted, so a
 * restart keeps its sessions without keeping the password.
 */
export async function initAuth(password: string | null | undefined): Promise<string> {
  const candidate = typeof password === 'string' ? password.trim() : '';
  if (candidate.length === 0) {
    active = null;
    return 'disabled (no --ui-password or KABMO_UI_PASSWORD given)';
  }

  const existingSecret = await readSessionSecret();
  const sessionSecret = existingSecret ?? crypto.randomUUID();
  // Written only when it is new, so a normal restart does not touch the file.
  if (!existingSecret) await writeSessionSecret(sessionSecret);

  active = {
    passwordHash: await hashPassword(candidate),
    // Derived, not hashed: this is the half that has to come out the SAME on
    // the next boot, which is what makes a restart keep its sessions.
    credentialKey: deriveCredentialKey(candidate, sessionSecret),
    sessionSecret,
  };
  return existingSecret
    ? 'enabled (password from this run)'
    : 'enabled (password from this run; new session secret generated)';
}

/**
 * Arm authentication from a credential a PREVIOUS process already hashed.
 *
 * This is the self-restart path. The replacement is spawned by
 * `kabmo restart`, which never had the plaintext — the server that armed
 * the restart did, and it has already hashed it. Handing the hash over instead
 * of the password is what keeps the plaintext from being respawned at all: a
 * `--ui-password` given to the original run never has to exist again, and the
 * sessions it signed stay valid because the credential key and the secret it
 * was derived from travel together.
 *
 * The secret is used as given rather than re-read from disk: if the file were
 * unreadable, reading it would mint a new secret, compute a different key, and
 * sign every session out on a restart the user did not ask for.
 */
export async function initAuthFromHandover(handover: CredentialHandover): Promise<string> {
  if (!handover.passwordHash || !handover.credentialKey || !handover.sessionSecret) {
    return initAuth(handover.password);
  }
  const existingSecret = await readSessionSecret();
  if (existingSecret !== handover.sessionSecret) await writeSessionSecret(handover.sessionSecret);
  active = {
    passwordHash: handover.passwordHash,
    credentialKey: handover.credentialKey,
    sessionSecret: handover.sessionSecret,
  };
  return 'enabled (credential handed over by the restarting instance)';
}

/**
 * Replace the active password at runtime — the `POST /api/auth/password` path.
 *
 * The session secret is deliberately REUSED, so a password change does not sign
 * the user out of this browser. It does revoke every OTHER session, because a
 * token carries a fingerprint of the credential key and that just changed.
 */
export async function replaceActivePassword(password: string): Promise<void> {
  const sessionSecret = active?.sessionSecret ?? (await readSessionSecret()) ?? crypto.randomUUID();
  if (!active) await writeSessionSecret(sessionSecret);
  active = {
    passwordHash: await hashPassword(password),
    credentialKey: deriveCredentialKey(password, sessionSecret),
    sessionSecret,
  };
}

/**
 * Revoke every session everywhere, by rotating the signing secret.
 *
 * A session token is stateless — an HMAC over its expiry and a fingerprint of
 * the password hash — so there is no list of issued tokens to walk and mark
 * dead. Rotating the secret is what makes every existing token fail
 * verification at once, which is the only revocation a stateless design has, and
 * it is the stronger form: a copied cookie dies with the rest.
 *
 * The new secret is persisted, so the revocation survives a restart. If the
 * write fails the rotation still applies to this process, which is the useful
 * half — the caller is told so it can say the revocation is temporary.
 */
export async function revokeAllSessions(): Promise<{ revoked: boolean; persisted: boolean }> {
  const nextSecret = crypto.randomUUID();
  const persisted = await writeSessionSecret(nextSecret);
  // Keep the current password hash: the user asked to end sessions, not to
  // change their password.
  if (active) active = { ...active, sessionSecret: nextSecret };
  return { revoked: true, persisted };
}

/**
 * The active config, or null when authentication is off.
 *
 * Synchronous by design: the value is settled before the first request, so a
 * handler cannot observe a half-initialised state, and there is no per-request
 * I/O to fail.
 */
export function loadAuthConfig(): ActiveAuthConfig | null {
  return active;
}

/**
 * Whether UI auth is active for this run. Read by the health endpoint and the CLI.
 */
export function isAuthEnabled(): boolean {
  return active !== null;
}

export interface AuthenticatedAccount {
  id: string;
  name: string;
  role: AccountRole;
  epoch: number;
}

/** The public summary of an account record, for the bootstrap and responses. */
function summaryOf(record: AccountRecord): AuthenticatedAccount {
  return { id: record.id, name: record.name, role: record.role, epoch: record.sessionEpoch };
}

/**
 * The account a cookie or device token belongs to, or null.
 *
 * Synchronous by construction: the account cache is loaded at boot and updated
 * by the account routes, so the gate costs one HMAC and one map lookup. Open
 * instances answer the root account because there is no identity to check.
 */
export function authenticatedAccount(request: Request): AuthenticatedAccount | null {
  if (!active) return summaryOf(rootAccount());
  const token = readSessionCookie(request);
  if (token) {
    const claims = readSessionAccount(token);
    if (claims) {
      const record = getAccount(claims.accountId);
      if (record && record.role !== 'root') {
        if (
          verifySessionToken(token, {
            sessionSecret: active.sessionSecret,
            credentialKey: record.credentialKey ?? '',
            accountId: record.id,
            epoch: record.sessionEpoch,
          })
        ) {
          return summaryOf(record);
        }
      } else if (record?.role === 'root' && claims.epoch === 0) {
        if (
          verifySessionToken(token, {
            sessionSecret: active.sessionSecret,
            credentialKey: active.credentialKey,
            accountId: 'root',
            epoch: 0,
          })
        ) {
          return summaryOf(record);
        }
      }
    }
  }
  const device = verifyDeviceAccount(bearerToken(request)) ?? verifyDeviceAccount(readDeviceCookie(request));
  if (device) {
    const record = getAccount(device.accountId);
    if (record) return summaryOf(record);
  }
  return null;
}

/**
 * Whether this request carries a valid session.
 *
 * A request with no active config is authenticated by definition — there is
 * nothing to check it against — so callers that need to distinguish "no
 * password required" from "valid session" must consult `isAuthEnabled()` first.
 */
export function isAuthenticatedRequest(request: Request): boolean {
  if (!active) return true;
  return authenticatedAccount(request) !== null;
}

/** JSON body for a rejected API call, or a redirect for a document request. */
function rejectionResponse(pathname: string, wantsHtml: boolean): Response {
  if (wantsHtml || !pathname.startsWith('/api/')) {
    // The login screen is the shell itself, so a document request is sent there
    // rather than answered with a body it could not render.
    return new Response(null, { status: 302, headers: { location: LOGIN_PATH, 'cache-control': 'no-store' } });
  }
  return new Response(JSON.stringify({ error: 'UI authentication required', locked: true }), {
    status: 401,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/**
 * The gate itself. Resolves to a `Response` to reject, or `undefined` to
 * continue.
 *
 * Async because the agent-token rule is a tree question, and answering it needs
 * one indexed read of `session_relations`. The gate still never touches the
 * request body: the measured Elysia trap is about passing the context to a
 * helper, not about awaiting.
 *
 * `clientAddress` comes from the socket (Elysia's `server.requestIP`) and is
 * recorded for the login route, which throttles by it. It is optional so a test
 * can exercise the gate without a listener.
 *
 * Preflight is passed through: an `OPTIONS` carries no credentials by design and
 * the routes that matter are same-origin, so rejecting it would only break
 * browsers that probe.
 */
export async function authGate(request: Request, clientAddress?: string): Promise<Response | undefined> {
  if (request.method === 'OPTIONS') return undefined;

  rememberClientAddress(request, clientAddress);

  const pathname = new URL(request.url).pathname;

  // The login screen is for someone who has no session. A visitor who already
  // has one — a bookmarked `/login`, a stale tab, a hand-typed address, or the
  // back button after signing in — is sent to the app instead of being shown a
  // form that would only re-authenticate what it already is.
  //
  // Checked BEFORE the public-path shortcut, because that shortcut is what used
  // to let `/login` render the workspace at a URL that says otherwise. It also
  // covers the case where authentication is off entirely, where there is
  // nothing to log into at all.
  if (pathname === LOGIN_PATH && isAuthenticatedRequest(request)) {
    return new Response(null, { status: 302, headers: { location: '/', 'cache-control': 'no-store' } });
  }

  if (isPublicPath(pathname)) return undefined;

  if (!active) return undefined;

  const account = authenticatedAccount(request);
  if (account) {
    // Verification is the only reliable "last connect" signal for a paired
    // device; a cookie session has no device to mark.
    const device = verifyDeviceAccount(bearerToken(request)) ?? verifyDeviceAccount(readDeviceCookie(request));
    if (device) await markDeviceConnected(device.deviceId);
    const denial = await workspaceGate(pathname, account.id);
    if (denial) return denial;
    return undefined;
  }

  // An agent subprocess carries a bearer token instead of a cookie. The rule is
  // a session TREE, not a path id — see `agent-gate.server.ts` for why.
  const apiToken = await verifyApiToken(bearerToken(request));
  if (apiToken) return authorizeApiToken(apiToken, request, pathname);

  const agent = await agentGate(request, pathname);
  if (agent.kind === 'pass') return undefined;
  if (agent.kind === 'deny') return agent.response;

  // A paired device carries its own token, and it is good for the whole console
  // rather than one path: the device is a browser, not a subprocess. Revoking
  // the device removes the hash from the cache, so the next request fails here.
  // The cookie form is what a webview can actually send — it cannot attach a
  // header to its own page requests or to a WebSocket upgrade.
  //
  // Verification is also the only reliable "last connect" signal: no shell
  // reports after pairing, so a timestamp written by the claim route alone
  // would show the pairing date. Throttled to one write per device per minute.
  const device = verifyDeviceAccount(bearerToken(request)) ?? verifyDeviceAccount(readDeviceCookie(request));
  if (device) {
    await markDeviceConnected(device.deviceId);
    return undefined;
  }

  const wantsHtml = (request.headers.get('accept') ?? '').includes('text/html');
  return rejectionResponse(pathname, wantsHtml);
}
