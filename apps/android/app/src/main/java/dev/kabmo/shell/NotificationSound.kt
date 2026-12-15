package dev.kabmo.shell

/**
 * The notification sounds, as PURE choices and resource/channel names.
 *
 * The console picks a built-in preset id or `custom:<id>` per event and sends
 * it with the notification. Android takes a notification's sound from its
 * channel, and a channel's sound is fixed at creation, so each selected sound
 * gets its own channel id and the previous channel for that slot is removed
 * when the choice changes.
 *
 * Built-in presets are `res/raw/kabmo_*.wav` copied from
 * `assets/notification-sound/`; an uploaded sound is a WAV cached in app files
 * and served to the system through `NotificationSoundProvider`.
 */
object NotificationSound {

    const val CUSTOM_PREFIX = "custom:"
    private const val CHANNEL_REVISION = "v2"

    private val PRESET_IDS = setOf(
        "classic",
        "attention",
        "soft-bell",
        "bright-arpeggio",
        "deep-settle",
        "double-pulse",
        "glass-tap",
        "warm-call",
        "echo-ping",
        "closing-chord",
    )

    /**
     * `android.resource://<package>/<type>/<name>` — what `NotificationChannel.setSound` takes.
     *
     * Look the resource up by TYPE and NAME, never by the numeric R id: AAPT
     * assigns ids alphabetically, so adding one raw file shifts every later id.
     * A channel created before the shift keeps the old numeric URI and plays a
     * different sound after an upgrade. The name survives resource-table changes.
     */
    fun resourceUri(packageName: String, type: String, name: String): String =
        "android.resource://$packageName/$type/$name"

    /** True for the event that means "the agent cannot continue without you". */
    fun isAttention(kind: String): Boolean = kind == "ask"

    /** The settings slot whose sound choice an event uses. */
    fun slot(kind: String): String = if (isAttention(kind)) "wait" else "done"

    /** The built-in default for an event kind. */
    fun defaultChoice(kind: String): String = if (isAttention(kind)) "attention" else "classic"

    /** The id inside `custom:<id>`, or null for a built-in/unknown choice. */
    fun customId(choice: String): String? {
        if (!choice.startsWith(CUSTOM_PREFIX)) return null
        return choice.substring(CUSTOM_PREFIX.length).trim().takeIf { it.isNotEmpty() }
    }

    fun isCustom(choice: String): Boolean = customId(choice) != null

    /** A safe file and channel segment; upload ids are UUIDs in practice. */
    fun key(raw: String): String {
        val cleaned = raw.map { ch ->
            if (ch.isLetterOrDigit() || ch == '_' || ch == '-') ch else '_'
        }.joinToString("").take(80)
        return cleaned.ifEmpty { "sound" }
    }

    /** Resolve a wire choice to a known preset, an upload, or the kind's default. */
    fun choiceFor(kind: String, sound: String): String {
        val candidate = sound.trim()
        if (candidate in PRESET_IDS) return candidate
        if (isCustom(candidate)) return candidate
        return defaultChoice(kind)
    }

    /** The channel carrying this sound; the default pair keeps its versioned IDs. */
    fun channelFor(kind: String, sound: String): String {
        val choice = choiceFor(kind, sound)
        if (!isAttention(kind) && choice == "classic") return AndroidNotifier.CHANNEL_ID
        if (isAttention(kind) && choice == "attention") return AndroidNotifier.ATTENTION_CHANNEL_ID
        val id = customId(choice)?.let { "custom_${key(it)}" } ?: choice.replace('-', '_')
        return "kabmo-${slot(kind)}-$id-$CHANNEL_REVISION"
    }

    /**
     * Channels created by older builds, which cannot be updated in place: a
     * channel's sound is frozen at creation. They must be deleted so an upgrade
     * replaces the old URI with the stable-name URI below.
     */
    fun isLegacyChannel(id: String): Boolean {
        if (id == AndroidNotifier.CHANNEL_ID || id == AndroidNotifier.ATTENTION_CHANNEL_ID) return false
        if (id.startsWith("kabmo-agent") || id.startsWith("kabmo-attention")) return true
        if (id.startsWith("kabmo-done-") || id.startsWith("kabmo-wait-")) {
            return !id.endsWith("-$CHANNEL_REVISION")
        }
        return false
    }

    /** The res/raw resource for a built-in choice; an upload falls back to the kind default. */
    fun soundResource(kind: String, sound: String): Int = when (choiceFor(kind, sound)) {
        "attention" -> R.raw.kabmo_attention
        "soft-bell" -> R.raw.kabmo_soft_bell
        "bright-arpeggio" -> R.raw.kabmo_bright_arpeggio
        "deep-settle" -> R.raw.kabmo_deep_settle
        "double-pulse" -> R.raw.kabmo_double_pulse
        "glass-tap" -> R.raw.kabmo_glass_tap
        "warm-call" -> R.raw.kabmo_warm_call
        "echo-ping" -> R.raw.kabmo_echo_ping
        "closing-chord" -> R.raw.kabmo_closing_chord
        "classic" -> R.raw.kabmo_notification
        else -> if (isAttention(kind)) R.raw.kabmo_attention else R.raw.kabmo_notification
    }

    /** The channel's label, so the two sounds are distinguishable in Settings. */
    fun channelLabel(kind: String): Int =
        if (isAttention(kind)) R.string.attention_channel else R.string.notification_channel

    /** The channel's description: what will arrive on it. */
    fun channelDescription(kind: String): Int =
        if (isAttention(kind)) R.string.attention_channel_description else R.string.notification_channel_description
}
