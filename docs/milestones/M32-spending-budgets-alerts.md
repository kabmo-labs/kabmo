# Spending budgets and usage alerts

Research, 2026-12-16. Question: Kabmo already indexes per-day token cost per provider, model
and project and already reads provider quota windows. Can it also let an operator set a
budget ("warn at $20/month for this project", "alert when a quota window drops below 10%")
and deliver an alert through the existing notification feed before a run goes over?

Status: **partial** — budget CRUD, evaluator, rollup spend query, alert history, UI and pause check on new prompts landed; quota-percent rules, OS alert delivery and pause enforcement on existing sessions are owed (2026-12-17).

## 1. What exists today

| Piece | File | Job |
|---|---|---|
| Usage index | `src/server/lib/usage/index-schema.server.ts` | `usage_rollup` keyed by `(session_file, day, harness, provider, model, project)` with token counts and `cost_total`/component costs; `usage_index_file` incremental cursor |
| Usage report | `src/server/lib/usage/report.server.ts`, route `src/server/routes/settings/usage.ts` | provider balance, plan windows, per-model spend, saved resets, token table |
| Quota windows | `src/server/lib/usage/accounts/*` | Codex/Claude/Antigravity/omp account quota readings (`UsageLimitWindow`) |
| Windows/tabs | `src/server/lib/usage/window.ts`, `usage-settings/*` | day/week/month/all-time ranges, per-provider/model breakdown |
| Notifications | `src/server/lib/notifications/feed.server.ts`, `src/shared/lib/notifications/events.ts` | server-decided events `finish`, `error`, `ask`; stored in `notification_events`, fanned out to realtime + SSE |

There is no budget entity, no threshold evaluation and no alert event. The notification
kinds are a closed union, and the settings page has switches only per event/platform.

## 2. Proposed product shape

- **Budgets page** (Settings → Usage → Budgets, or a section in the Usage panel): rows of
  rules scoped by `global | workspace (project) | provider | model | harness`, period
  `day | week | month | custom month-day`, amount in USD (and optionally a quota-percent
  rule), warning thresholds (e.g. 50/80/100%), optional `pause` action.
- **Visibility in place**: the Usage panel's tiles show `spent / budget` and remaining;
  the Context panel header or composer access row shows the project budget state when one
  applies; a banner explains an active pause.
- **Alert delivery**: a sixth notification identity or a dedicated settings switch (the
  event model is deliberately three opt-in booleans; budget alerts need their own opt-in,
  not to be silently enabled under `notifyOnError`).
- **Evaluation cadence**: server-side, event-driven where possible:
  1. after a run settles (existing `registerRunSettledReporter` hook) and after the usage
     index pass updates rollups;
  2. on a schedule tick (e.g. hourly) to catch provider quota windows and period rollovers;
  3. on manual usage refresh.
  Threshold crossing is edge-triggered per `(budget, period)` with a persisted marker so a
  restart or a second poll does not re-announce. Crossing is evaluated against the period's
  own `day` bucket window, reusing `window.ts`.

## 3. Data model

- `usage_budgets` — `{ id, scope_kind, scope_value, period, amount_usd, thresholds,
  action, enabled, created_at, updated_at }`.
- `usage_budget_state` — `{ budget_id, period_key, last_level, last_notified_at,
  paused_at }` so each period/level announces once.
- `usage_budget_events` (or reuse `notification_events` with a `budget` kind and
  payload) for history shown in the Budgets page.
- `budget` evaluation lives in `src/server/lib/usage/budget.server.ts` with a pure
  `evaluateBudget(report, rule, state)` helper in shared/server split, matching the project's
  pure-core + IO-wrapper pattern.

## 4. Enforcement semantics (the risky part)

- **Warn by default.** A budget rule may be created with action `warn`; `pause` is opt-in
  and only applies to new prompts/runs in the scoped workspace/provider. It must not kill an
  in-flight run without an explicit operator action; the UI states "new prompts are paused
  until you raise the budget or resume".
- **Unpriced usage is not zero.** `usage_rollup` has `unpriced`; a budget on a model with
  unpriced runs must surface "N unpriced records" rather than claiming the cap is safe.
- **Quota windows vs spend**: provider-reported quota (plan window) and locally computed
  cost are different facts. A rule should carry which source it evaluates; never blend
  them silently.
- **Timezone/period**: `day` keys are the index's own string dates; period rollovers must
  use the configured timezone consistently with `schedule/timezone.ts`, and a rule edited
  mid-period does not re-fire lower thresholds already passed in that period.

## 5. Risks and non-goals

- **Provider pricing drift**: cost uses omp's catalog; a model with changed pricing
  re-prices historical rows only after the index version/scan rules allow. Budget alerts
  should name the pricing snapshot time.
- **Scale**: evaluation reads rollups, not transcripts; per-workspace budgets should be one
  indexed `GROUP BY`, measured against a real index before shipping.
- **Non-goals**: hard provider API spend control, cross-instance shared budgets, currency
  conversion, billing exports for teams.

## 6. Verification plan

1. Pure evaluation tests: threshold crossing sequence (0→50→80→100), repeated evaluations
   no duplicate alert, period rollover resets state, unpriced records reported, disabled
   rule ignored, custom window/date edges.
2. Route tests for CRUD validation (negative amount, unknown scope, duplicate rule) and
   refusal with a sentence on invalid bodies.
3. Integration: seed `usage_rollup`, run settle hook, assert one notification event with
   the expected title/body and a second eval produces none; assert pause blocks a new
   prompt in the scoped workspace only.
4. UI smoke desktop + phone: create a rule, see `spent / budget` on the Usage panel,
   trigger the alert and see it in the notification stream.

## 7. Recommendation

Start with warn-only budgets over `usage_rollup` plus quota-percent alerts, reusing
`window.ts`, the notification feed and the Usage panel. Add pause enforcement in a second
phase behind its own explicit action and with unpriced/quota caveats printed on the card.
