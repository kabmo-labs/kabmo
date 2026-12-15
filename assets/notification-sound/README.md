# Kabmo notification sounds

Ten built-in preset files, and they are the ONLY copies:

- `kabmo_notification.wav` — the `classic` preset, used for a run finished or failed by default.
- `kabmo_attention.wav` — the `attention` preset, used when the agent waits for an answer by default.
- `kabmo_<preset_id_with_underscores>.wav` — the other eight presets in
  `src/shared/lib/notifications/sound-catalog.ts`.

A **native** notification plays the selected preset, or a saved upload the shell
was handed / downloaded, from these files; the browser/PWA synthesizes the same
envelopes with Web Audio, and its custom uploads are normalized to WAV before
they reach the server so every shell can play them.

One name everywhere: Android resource names allow only `[a-z0-9_]`, and the other
bundles take the name as-is, so everything references these strings via
`notificationSoundAssetFile()`.

## Why the Apple bundles version the file name

`UNNotificationSound(named:)` caches a **failed** lookup by name: a name that was
ever missing stays missing even after the file is added, and the platform plays
its own tone instead. The macOS and iOS bundle scripts therefore copy the files
as `<base>-<version>.wav`, and the runtime builds the same string from
`CFBundleShortVersionString`. Every release is a fresh lookup, and the two sides
cannot drift because the version is the one the bundle already declares. Android
and Linux keep the fixed names: their sound is bound to a channel or a path, not
to a cached lookup.

## Why the files exist instead of being generated per platform

|Platform|API|What it takes|
|---|---|---|
|Android|`NotificationChannel.setSound`|a `res/raw` resource URI or a content URI for an upload (one channel per sound)|
|iOS / macOS|`UNNotificationSound(named:)`|a file in the app bundle or `Library/Sounds`|
|Linux|`notify-send --hint=string:sound-file:` (or a local player when `GetCapabilities` has no `sound`)|a path the daemon can read|
|Windows|`Shell_NotifyIcon` with `NIIF_NOSOUND`, then `PlaySound`|an embedded preset or an upload written to `%TEMP%`|

`generate.mjs` imports `NOTIFICATION_SOUND_PRESETS` from
`src/shared/lib/notifications/sound-catalog.ts`, renders every preset through
the shared envelope renderer (`src/shared/lib/notifications/sound-preset-render.ts`),
and applies `normalizationGainForSamples(...)` from
`src/shared/lib/notifications/sound-loudness.ts` (`bun assets/notification-sound/generate.mjs`).
Every file lands on the same active RMS (0.18) with a 0.9 peak ceiling before
the user's volume control. Browser Web Audio playback applies the same
normalization gain to the same envelope; uploaded WAVs are normalized at intake
and existing saved WAVs are normalized by the sound route when served.

Nothing copies these files into a source tree — the Android Gradle build, the
iOS/macOS bundle scripts, the Linux binary (`include_bytes!`) and the Windows
build all read this directory.
