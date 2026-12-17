# Push notifications for phones and closed browsers

Research, 2026-12-16. Question: the server already decides notifications and stores them in
`notification_events`, and the Android shell keeps a foreground-service watcher for them.
Can a phone (or a closed browser tab) still receive a banner without the Android shell — via
Web Push or a self-hosted third-party channel — while keeping the same event switch and
session-tap behaviour?

Status: **partial** — VAPID/RFC 8291 encryption, subscription API, service-worker push/deep link, ntfy channel and settings card landed; device/browser delivery smoke, bounded push retries and iOS specifics remain owed (2026-12-17).

## 1. What exists today

| Piece | File | Job |
|---|---|---|
| Event decision | `src/server/lib/notifications/feed.server.ts` | server-side transitions `finish`/`error`/`ask`; settings gate; fan-out to realtime topic + SSE listeners |
| Event shape | `src/shared/lib/notifications/events.ts` | `{ id, kind, sessionId, title, body, sound, at, durationMs }`; cursor `id` |
| SSE | `src/server/routes/notifications/stream.ts` | cursor-resumable stream for native shells |
| Android watcher | `apps/android/app/src/main/java/dev/kabmo/shell/NotificationWatchService.kt`, `WatchPolicy.kt` | foreground service running while app is away, gated by `WatchPolicy` and opt-in |
| Browser fallback | page Notification API hook | only with permission already granted and an open page; cannot fire while the page is closed |
| Service worker | `public/sw.js` | only caches `/_dev-assets/client/*` for dev PWA installability; **no `push` or `notificationclick` listener** |
| Settings | `src/shared/lib/notifications/settings.ts` | event switches (all default false) and desktop/mobile platform masters |

No VAPID keys, push subscription storage, Web Push sender, or external channel adapter
(ntfy/Apprise) exist in the repo.

## 2. Proposed channels

Model notification delivery as a small channel seam beside the existing feed (the feed
remains the one place an event is decided; channels consume the same event record):

1. **Web Push (VAPID)** — browser standard, works for an installed PWA / closed tab when
   the browser delivers it.
   - `push_subscriptions` table: `{ id, account_id?, endpoint_hash, endpoint, keys_p256dh,
     keys_auth, user_agent, created_at, last_success_at, failure_count }`. The endpoint is a
     capability URL; it is stored to send, and returned masked in any admin read.
   - `GET /api/notifications/push/public-key`, `POST /api/notifications/push/subscribe`,
     `POST /api/notifications/push/unsubscribe`.
   - VAPID private key generated once and stored 0600 under `<dataDir>` (same rule as
     `dictation.json` — never in `app_settings` because that map is injected into the page).
   - Service worker handles `push` → `showNotification(title, body, tag, data.sessionId)`
     and `notificationclick` → open/focus the app on `?sessionId=…`. Reuse the event's
     `tag` so a session's banner replaces rather than stacks.
   - The payload is minimal (title, body, kind, sessionId, url); no prompt or transcript
     content.
2. **External/self-hosted channel (ntfy / Apprise / generic)** — for users who prefer a
   phone app or a self-hosted push service, configured in Notifications settings with URL
   and optional auth token. This overlaps M33's outbound webhooks intentionally: M33 owns
   generic event webhooks; this milestone owns a user-facing notification channel with
   formatted title/body/priority. They must share one outbox/delivery worker, not two.
3. **Android shell SSE** stays as the existing channel; delivery choice must not make the
   same event ring twice on a device that has both an open app and a push subscription —
   document the precedence (e.g. skip push when an attached client reports the event
   consumed, or rely on tag dedupe in the OS).

## 3. Where the code lands

- `src/server/lib/notifications/channels/{webpush,ntfy}.server.ts` each implement
  `deliver(event, subscription)` and return a per-attempt result; a `dispatcher.server.ts`
  runs from the feed recorder via an outbox, never synchronously inside the run settle.
- Reuse `notification_events` as the durable source and add delivery rows keyed by event id
  + channel subscription, so retries and at-most-once dedupe are visible and bounded.
- Settings page gets a "Push" block per device class under the existing notification
  switches; the browser asks for push permission only when the user flips the switch
  (mirroring the existing "permission is asked only when switched on" rule).
- iOS: Web Push works only for an installed Home Screen web app on supported iOS versions,
  so the card must say that in words instead of silently failing; the native iOS shell's
  remote-push story is separate and not claimed here.
- The dev service worker currently only caches dev assets; production needs a real
  push-capable worker (or extend the existing file without breaking the dev cache rule).
  Test that `sw.js` is still served and registered as public, unauthenticated asset.

## 4. Risks and non-goals

- **Secrets and capability URLs**: push endpoints and ntfy tokens are credentials; mask
  reads, keep VAPID private key off disk-in-page paths, never log payloads.
- **Duplicate banners**: OS may show both shell and Web Push; one event id/tag and a
  documented precedence are required, verified on a real phone if hardware is available.
- **Offline/missed events**: Web Push is best-effort; the existing notification_events
  outbox retains recent rows so a tap can open the session, but no "deliver every missed
  event" guarantee is promised.
- **Non-goals**: APNs/FCM native push for the iOS shell, arbitrary template scripting,
  sending notification content from untrusted plugins, guaranteed delivery.

## 5. Verification plan

1. Unit tests for subscription CRUD, VAPID key generation file mode, channel dispatcher
   dedupe/retry, payload shape and masking.
2. Service-worker test (stub `self.addEventListener`) for `push` and `notificationclick`,
   including tag replacement and session URL.
3. Local integration with a fake push endpoint / fake ntfy server: one alert produces one
   delivery row, retries on 5xx/429 with backoff, no delivery when the event switch is off.
4. Browser smoke on desktop Chrome: subscribe, close the page, trigger a finish event from
   a scripted session, observe banner (if the test browser supports push delivery) and tap
   opens the session; at minimum verify subscription registration and service worker
   routing.
5. Android/phone run where hardware is available; otherwise state the unverified surface.

## 6. Recommendation

Start with Web Push over the existing feed + outbox, with a minimal payload and
notificationclick deep link, then add one external channel (ntfy) in a second phase. Keep
VAPID keys and subscription rows protected and make the iOS/Safari limitation explicit in
the settings copy.
