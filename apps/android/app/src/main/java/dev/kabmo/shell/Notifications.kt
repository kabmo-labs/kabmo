package dev.kabmo.shell

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.provider.Settings

/**
 * System notifications for the console: a run finished, an agent is blocked on
 * an answer, or a run failed.
 *
 * The console owns WHEN one is sent (three preferences, all off by default); this
 * shell owns HOW the platform draws it. Two commands, the same two the desktop
 * shells answer: `notification_request` and `notification_show`.
 *
 * ## Why the permission is requested from here
 *
 * On API 33+ `POST_NOTIFICATIONS` is a runtime permission, and a WebView cannot
 * ask for it. The page asks the shell, and the shell asks the user — the first
 * time a notification preference is switched on, never at launch. That is what
 * keeps the shipped-false defaults meaningful: a fresh install is not prompted
 * for banners it has not chosen.
 */
interface ShellNotifier {
    fun isGranted(): Boolean
    fun requestPermission()
    /**
     * Open the screen where this app's notification grant lives.
     *
     * The console offers the button only when the grant is DENIED, so this is
     * the way out of that state: a shell that cannot open such a screen must not
     * answer `canOpenSettings: true`.
     */
    fun openSettings()
    /**
     * Post one banner. `whenMs` is the event's own moment (0 = now) and
     * `durationMs` how long the run took (0 = not known, e.g. an `ask`).
     */
    fun show(
        title: String,
        body: String,
        kind: String,
        tag: String,
        sessionId: String,
        whenMs: Long,
        durationMs: Long,
        sound: String,
        soundData: String,
    ): Boolean
}

/**
 * The two notification commands, as a PURE function of the notifier.
 *
 * Split from `ServerHost` so the wire — the exact JSON the page settles its
 * promise with — can be tested on a plain JVM, where `android.app.Notification`
 * cannot exist. `null` means "not a notification command"; the host falls
 * through to its own switch.
 */
object NotificationCommands {

    fun answer(method: String, fields: Map<String, String>, notifier: ShellNotifier): String? {
        return when (method) {
            "notification_show" -> {
                val shown = notifier.show(
                    title = fields["title"].orEmpty(),
                    body = fields["body"].orEmpty(),
                    kind = fields["kind"].orEmpty(),
                    tag = fields["tag"].orEmpty(),
                    sessionId = fields["sessionId"].orEmpty(),
                    whenMs = fields["when"]?.toLongOrNull() ?: 0L,
                    durationMs = fields["durationMs"]?.toLongOrNull() ?: 0L,
                    sound = fields["sound"].orEmpty(),
                    soundData = fields["soundData"].orEmpty(),
                )
                if (shown) "{\"shown\":true}" else "{\"shown\":false}"
            }

            "notification_request" -> {
                notifier.requestPermission()
                if (notifier.isGranted()) "{\"granted\":true}" else "{\"granted\":false}"
            }

            /**
             * The grant, WITHOUT prompting.
             *
             * The console reads this at boot and whenever the Notifications page
             * is focused: a denied grant means every `show` is a no-op — banner
             * and chime both — so the page must keep its own cue and say that the
             * system is blocking it. `areNotificationsEnabled()` is the Android
             * answer (it covers both the runtime POST_NOTIFICATIONS grant and the
             * per-app toggle in system settings); `isGranted()` is that question.
             */
            "notification_state" ->
                if (notifier.isGranted()) {
                    "{\"status\":\"granted\",\"canOpenSettings\":true}"
                } else {
                    "{\"status\":\"denied\",\"canOpenSettings\":true}"
                }

            /** The screen that fixes a denial. The page ignores the answer. */
            "notification_settings_open" -> {
                notifier.openSettings()
                "{}"
            }

            else -> null
        }
    }
}

/**
 * The platform half of posting, usable from an Activity OR a Service.
 *
 * Split out of `AndroidNotifier` because the background watcher
 * (`NotificationWatchService`) has no Activity: it runs while the console is
 * closed, which is the whole point of the stream it reads. One implementation
 * of the channel, the intent and the tag means a banner posted by the watcher
 * and one posted by the page are the same notification, not two.
 */
object NotificationPoster {

    /** A notification, not media: the phone's notification volume and DND apply. */
    private val NOTIFICATION_AUDIO: AudioAttributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()

    /**
     * Whether a banner posted now would actually be shown.
     *
     * Two gates, and the second is why this is not just a permission check: on
     * API 33+ `POST_NOTIFICATIONS` can be GRANTED while the user has switched
     * Kabmo's notifications off in system settings, and Android then drops every
     * `notify()` without an error — the same silent failure macOS reports as
     * `authorizationStatus: Denied`. `areNotificationsEnabled()` (API 24+, this
     * app's floor) is the platform's own answer, so a `granted` here matches what
     * the shade will do, which is also what the console's awareness dialog reads.
     */
    fun isGranted(context: Context): Boolean {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        if (manager != null && !manager.areNotificationsEnabled()) return false
        return hasPostPermission(context)
    }

    /** The runtime permission alone — what a prompt must not re-ask. */
    fun hasPostPermission(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
    }

    fun show(
        context: Context,
        title: String,
        body: String,
        kind: String,
        tag: String,
        sessionId: String,
        whenMs: Long = 0L,
        durationMs: Long = 0L,
        sound: String = "",
        soundData: String = "",
    ): Boolean {
        // Nothing to say, or nothing the user allowed: no notification either way.
        if (title.isBlank() && body.isBlank()) return false
        if (!isGranted(context)) return false
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return false
        var choice = NotificationSound.choiceFor(kind, sound)
        var customUri: Uri? = null
        val customId = NotificationSound.customId(choice)
        if (customId != null) {
            if (soundData.isNotBlank()) NotificationSoundStore.installBase64(context, customId, soundData)
            if (NotificationSoundStore.exists(context, customId)) {
                customUri = NotificationSoundStore.uri(customId)
                grantSoundRead(context, customUri)
            } else {
                choice = NotificationSound.defaultChoice(kind)
            }
        }
        val channelId = NotificationSound.channelFor(kind, choice)
        val soundUri = customUri ?: presetSoundUri(context, kind, choice)
        ensureChannel(context, manager, kind, channelId, soundUri)
        // A tag lets a second notification for the same session REPLACE the first
        // (`finish` and `error` cannot both fire for one run, but a refreshed
        // reason should not stack). An empty tag falls back to one stable tag.
        manager.notify(
            tag.ifEmpty { AndroidNotifier.TAG },
            AndroidNotifier.NOTIFICATION_ID,
            build(
                context = context,
                title = title,
                body = body,
                channelId = channelId,
                soundUri = soundUri,
                sessionId = sessionId,
                whenMs = whenMs,
                durationMs = durationMs,
                requestCode = tag.ifEmpty { AndroidNotifier.TAG }.hashCode(),
            ),
        )
        return true
    }

    private fun grantSoundRead(context: Context, uri: Uri) {
        for (target in listOf("android", "com.android.systemui")) {
            try {
                context.grantUriPermission(target, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            } catch (_: Exception) {
                // A missing package on a vendor ROM must not stop the notification.
            }
        }
    }

    private fun presetSoundUri(context: Context, kind: String, choice: String): Uri {
        val resourceId = NotificationSound.soundResource(kind, choice)
        val resources = context.resources
        return Uri.parse(
            NotificationSound.resourceUri(
                resources.getResourcePackageName(resourceId),
                resources.getResourceTypeName(resourceId),
                resources.getResourceEntryName(resourceId),
            ),
        )
    }

    private fun ensureChannel(
        context: Context,
        manager: NotificationManager,
        kind: String,
        channelId: String,
        soundUri: Uri,
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            channelId,
            context.getString(NotificationSound.channelLabel(kind)),
            NotificationManager.IMPORTANCE_DEFAULT,
        ).apply {
            description = context.getString(NotificationSound.channelDescription(kind))
            // The console's selected sound, not the platform default. The page
            // stops playing its Web Audio cue inside a shell precisely because
            // the banner plays this one.
            setSound(soundUri, NOTIFICATION_AUDIO)
        }
        manager.createNotificationChannel(channel)
        // A channel's sound is fixed when it is created, so a changed selection
        // gets a new channel id. Keep only the current channel for this slot and
        // drop every channel built before the stable-name URI / revision.
        val prefs = context.getSharedPreferences("kabmo_notification_channels", Context.MODE_PRIVATE)
        val slot = NotificationSound.slot(kind)
        val otherSlot = if (slot == "wait") "done" else "wait"
        val previous = prefs.getString(slot, null)
        val other = prefs.getString(otherSlot, null)
        if (previous != null && previous != channelId && previous != other) {
            manager.deleteNotificationChannel(previous)
        }
        for (existing in manager.notificationChannels) {
            if (existing.id != channelId && NotificationSound.isLegacyChannel(existing.id)) {
                manager.deleteNotificationChannel(existing.id)
            }
        }
        prefs.edit().putString(slot, channelId).apply()
        manager.deleteNotificationChannel(AndroidNotifier.LEGACY_CHANNEL_ID)
    }

    private fun build(
        context: Context,
        title: String,
        body: String,
        channelId: String,
        soundUri: Uri,
        sessionId: String,
        whenMs: Long,
        durationMs: Long,
        requestCode: Int,
    ): Notification {
        // Tapping the notification opens the console ON THAT SESSION. The intent
        // carries the id and `MainActivity` forwards it to
        // `window.__kabmoOpenSession`; without it, a tap opened whichever chat
        // happened to be on screen.
        //
        // The request code is the notification's tag: two notifications are two
        // PendingIntents, so tapping an older one cannot deliver the newer
        // session. `FLAG_UPDATE_CURRENT` still replaces a repeat for the same tag.
        val open = PendingIntent.getActivity(
            context,
            requestCode,
            Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                if (sessionId.isNotBlank()) putExtra(AndroidNotifier.EXTRA_SESSION, sessionId)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(context, channelId)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
                .setPriority(Notification.PRIORITY_DEFAULT)
                .setSound(soundUri, NOTIFICATION_AUDIO)
        }
        return builder
            // A system glyph, not the launcher icon: a small icon is drawn as a
            // mask and an adaptive launcher icon does not survive that.
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentTitle(title.ifBlank { context.getString(R.string.app_name) })
            .setContentText(body)
            .setStyle(Notification.BigTextStyle().bigText(body))
            // The EVENT's moment, not the posting time: a banner delivered when
            // the app is next opened must not claim it just happened.
            .setWhen(if (whenMs > 0) whenMs else System.currentTimeMillis())
            .setShowWhen(true)
            // The shade has no duration slot; the subtext line is the one place
            // it can sit beside the timestamp without stealing body text.
            .apply { NotificationWatch.durationLabel(durationMs)?.let { setSubText(it) } }
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
    }
}

/** The notifier the page's bridge commands use: an Activity, for the prompt. */
class AndroidNotifier(private val activity: Activity) : ShellNotifier {

    override fun isGranted(): Boolean = NotificationPoster.isGranted(activity)

    /**
     * The app's notification screen, where the switch that is blocking banners
     * lives. API 26+ has a per-app page; 24–25 only the app's details page, which
     * still carries the notification toggle in the same place a user looks.
     */
    override fun openSettings() {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName)
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                .setData(Uri.parse("package:${activity.packageName}"))
        }
        activity.runOnUiThread { activity.startActivity(intent) }
    }

    override fun requestPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        // Only the RUNTIME permission is askable; the per-app toggle is a
        // settings screen, which `openSettings` handles.
        if (NotificationPoster.hasPostPermission(activity)) return
        // The permission dialog is an Activity/UI-thread API, and this arrives on
        // the WebView's JS thread.
        activity.runOnUiThread {
            activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_CODE)
        }
    }

    override fun show(
        title: String,
        body: String,
        kind: String,
        tag: String,
        sessionId: String,
        whenMs: Long,
        durationMs: Long,
        sound: String,
        soundData: String,
    ): Boolean = NotificationPoster.show(
        activity,
        title,
        body,
        kind,
        tag,
        sessionId,
        whenMs,
        durationMs,
        sound,
        soundData,
    )

    companion object {
        /**
         * The channel carrying the Kabmo chime.
         *
         * `-v3` and not the bare id: Android freezes a channel's sound at
         * creation, so an install that already had `kabmo-agent` or the numeric
         * `-v2` channel would keep the old tone for its whole lifetime. Older
         * channels are deleted when this one is created.
         */
        const val CHANNEL_ID = "kabmo-agent-v3"
        /** The ask channel: its own sound, so "waiting for you" is unmistakable. */
        const val ATTENTION_CHANNEL_ID = "kabmo-attention-v3"
        /** The pre-chime channels, removed on first post after an upgrade. */
        const val LEGACY_CHANNEL_ID = "kabmo-agent"
        /** The session a notification tap opens, read by `MainActivity`. */
        const val EXTRA_SESSION = "dev.kabmo.shell.OPEN_SESSION"
        const val TAG = "kabmo"
        const val NOTIFICATION_ID = 0x4b41
        const val REQUEST_CODE = 0x4b42
    }
}
