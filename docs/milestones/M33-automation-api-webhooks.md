# Automation API tokens and webhooks

Research, 2026-12-16. Question: Kabmo has three credential paths today — browser session
cookie, paired device token, per-session agent token — and a server-side notification feed.
Can an operator create a scoped personal token for CI/scripts, and subscribe an external
system (Slack, ntfy, a CI job) to run events such as finished, failed or waiting?

Status: **done** — scoped hashed API tokens, auth-gate enforcement, signed webhook outbox with retries/SSRF guards and settings UI landed (2026-12-17).

## 1. What exists today

| Piece | File | Job |
|---|---|---|
| Auth gate | `src/server/lib/auth/guard.ts` | one `onBeforeHandle` covering REST, SSE and WS; accepts session cookie, device bearer/cookie, agent bearer |
| Agent tokens | `packages/kabmo-session/src/relations/agent-token.server.ts` | `kabmo_agent_…` bearer, SHA-256 hash stored in `session_agent_tokens`, scoped to one session |
| Device tokens | `src/server/lib/connect/devices.server.ts`, `src/server/routes/connect/devices.ts` | paired phones; list and revoke; route/RTT reporting |
| Notification feed | `src/server/lib/notifications/feed.server.ts`, `src/shared/lib/notifications/events.ts` | records `finish`/`error`/`ask` events with cursor; fan-out to realtime topic and SSE |
| Agent tree API | `src/server/lib/auth/agent-gate.server.ts`, `agent-tree-gate` | agent token allows tree-scoped control (see M22) |

There is no personal/API token table or UI, no token scope beyond a session or tree, no
incoming webhook trigger and no outbound webhook delivery. The existing Connect page is
about devices and tunnels, not automation credentials.

## 2. Two independent features

### A. Scoped API tokens

- **Token entity**: `api_tokens { id, name, token_hash, scopes, workspace_scope,
  created_at, last_used_at, expires_at, revoked_at }`; display the secret once on creation,
  store only SHA-256 (same rule as agent tokens). Prefix `kabmo_api_`.
- **Scopes** (explicit allow-list, default read-only): `sessions:read`,
  `changes:read`, `usage:read`, `schedules:read`, `schedules:write`, `prompts:send`
  (phase 2), `events:read`. A token with no matching scope is refused with a sentence naming
  the missing scope, not 401 ambiguity.
- **Workspace bound**: optional `workspace_root`/repo scope; the existing
  `workspace-gate.server.ts` rules apply to every fs/session read.
- **Gate integration**: extend the gate's credential resolution order after device/agent
  tokens. Keep the gate synchronous: cache verified hashes in memory like agent tokens,
  update on mint/revoke, reload at boot. `last_used_at` is written at most once per minute
  per token (same throttle idea as paired-device touch).
- **Routes** already exist to be consumed read-only: `GET /api/sessions/list`,
  `GET /api/chat/:id`, `GET /api/sessions/:id/changes`, `GET /api/settings/usage`,
  `GET /api/schedule`, `GET /api/health`. Avoid duplicating handlers: gate the same
  loaders and document the subset.
- **UI**: Settings → Connect (or a new Automation section) list, create dialog naming
  scopes and expiry, reveal-once secret, revoke. Phone layout uses the same form.

### B. Outbound webhooks

- **Subscription**: `{ id, url, secret, events: ['run.finish','run.error','ask',
  'schedule.complete','budget.threshold'], workspace_scope?, enabled }`. Secret generated
  and shown once; signing `X-Kabmo-Signature: sha256=<hmac>` over timestamp + raw body.
- **Producer**: the notification feed is the natural event source for `finish/error/ask`;
  schedule runtime and budget evaluation emit their own events through one shared outbox.
- **Delivery**: `webhook_deliveries` outbox row per attempt with status, response code,
  latency and truncation flag; retry with exponential backoff (bounded attempts), at-least
  once with a delivery id for receiver dedupe. Runs on a global timer like the schedule
  runner, never inside the run's settle path (a slow HTTP endpoint must not slow a run).
- **Safety**: outbound URLs are operator-configured; restrict to http/https, refuse
  redirects to private/loopback/link-local addresses on redirect, cap response read,
  time out each attempt, and never send full prompts/transcripts by default — the event
  payload carries session id, title, kind, duration, outcome, link; richer data requires a
  token the receiver uses to call the API.

## 3. Inbound triggers (later)

The Kanban plugin already exposes a board to agents through MCP; a future inbound
`POST /api/hooks/:id` with a token could create a scheduled/one-shot run. That is a
separate risk surface (prompt injection from untrusted payloads, rate limits) and should
not ride in the same phase as read-only tokens + outbound webhooks.

## 4. Risks and non-goals

- **Credential leakage**: tokens are shown once, stored hashed, revoked from the same list
  that shows last use. The settings bootstrap must never include token secrets.
- **SSRF and abuse**: outbound webhooks can reach internal services; document that it is
  operator-configured and block obvious metadata endpoints. Retry storms must be capped.
- **Auth-off mode**: the gate is open by default; API tokens matter when authentication is
  actually enabled. The UI must say when the server has no password set so a token gives
  no protection ("UI auth is off; anyone who can reach this server has this access").
- **Non-goals**: OAuth apps, per-user accounts beyond the existing account table, inbound
  GitHub webhooks in v1.

## 5. Verification plan

1. Gate tests: token hash verification, scope allow/deny per route, workspace scope
   refusal, revoked/expired token, auth-off behavior, boot cache reload.
2. Route tests: create token with validation errors; list never returns hash; revoke makes
   the next call 401; secret shown once.
3. Webhook tests with a local fake receiver: signature verification, event payload shape,
   retry/backoff and delivery status rows, timeout, non-2xx handling, redirect-to-loopback
   refusal, no deliverer blocking a run settle.
4. UI smoke desktop + phone: create, copy once, revoke; webhook test delivery button
   reports the receiver's status.
5. Confirm an existing browser session and agent token path still work unchanged.

## 6. Recommendation

Ship scoped read-mostly API tokens and outbound webhooks first, both built on the existing
auth gate and notification outbox. Keep prompt-sending and inbound triggers as a later
phase with their own threat model.
