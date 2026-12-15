package dev.kabmo.shell

import android.content.Context
import android.net.Uri
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Uploaded notification sounds cached for Android channels.
 *
 * The page sends the selected upload's WAV bytes over the bridge; the background
 * watcher downloads them from the server with the WebView's own session cookie.
 * Either copy is written to app-private storage and exposed read-only through
 * [NotificationSoundProvider], which the notification channel points at.
 */
object NotificationSoundStore {
    private const val DIR = "notification_sounds"
    private const val PREFS = "kabmo_notification_sound_cache"
    private const val KEY_REVISION = "revision"
    private const val REVISION = "loudness-v1"
    private const val MAX_BYTES = 2 * 1024 * 1024

    /**
     * Drop cached WAVs once when the normalization policy changes. An older
     * install cached an unnormalized upload; the background watcher skips
     * downloading when a file exists, so the revision is what makes it fetch
     * the normalized bytes instead of replaying the old loud/quiet file.
     */
    private fun ensureRevision(context: Context) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        if (prefs.getString(KEY_REVISION, null) == REVISION) return
        File(context.filesDir, DIR).listFiles()?.forEach { it.delete() }
        prefs.edit().putString(KEY_REVISION, REVISION).apply()
    }

    fun file(context: Context, id: String): File =
        File(File(context.filesDir, DIR).apply { mkdirs() }, "${NotificationSound.key(id)}.wav")

    fun exists(context: Context, id: String): Boolean {
        ensureRevision(context)
        return file(context, id).isFile
    }

    fun uri(id: String): Uri =
        Uri.parse("content://${NotificationSoundProvider.AUTHORITY}/${NotificationSound.key(id)}.wav")

    fun isWav(bytes: ByteArray): Boolean =
        bytes.size >= 12 &&
            bytes[0] == 'R'.code.toByte() && bytes[1] == 'I'.code.toByte() &&
            bytes[2] == 'F'.code.toByte() && bytes[3] == 'F'.code.toByte() &&
            bytes[8] == 'W'.code.toByte() && bytes[9] == 'A'.code.toByte() &&
            bytes[10] == 'V'.code.toByte() && bytes[11] == 'E'.code.toByte()

    fun install(context: Context, id: String, bytes: ByteArray): Boolean {
        if (!isWav(bytes) || bytes.size > MAX_BYTES) return false
        ensureRevision(context)
        val target = file(context, id)
        if (target.isFile && target.length() == bytes.size.toLong() && target.readBytes().contentEquals(bytes)) {
            return true
        }
        return try {
            target.parentFile?.mkdirs()
            target.writeBytes(bytes)
            true
        } catch (_: Exception) {
            false
        }
    }

    fun installBase64(context: Context, id: String, data: String): Boolean {
        if (data.isBlank()) return false
        val bytes = try {
            Base64.decode(data, Base64.DEFAULT)
        } catch (_: IllegalArgumentException) {
            return false
        }
        return install(context, id, bytes)
    }

    fun download(context: Context, baseUrl: String, id: String, cookie: String?): Boolean {
        return try {
            val encoded = URLEncoder.encode(id, "UTF-8")
            val connection = (URL("$baseUrl/api/settings/notification-sounds?id=$encoded").openConnection()
                as HttpURLConnection).apply {
                requestMethod = "GET"
                instanceFollowRedirects = false
                connectTimeout = 10_000
                readTimeout = 10_000
                if (!cookie.isNullOrBlank()) setRequestProperty("Cookie", cookie)
            }
            try {
                if (connection.responseCode != HttpURLConnection.HTTP_OK) return false
                val bytes = connection.inputStream.use { input ->
                    val out = ByteArrayOutputStream()
                    val buffer = ByteArray(8192)
                    while (true) {
                        val read = input.read(buffer)
                        if (read < 0) break
                        out.write(buffer, 0, read)
                        if (out.size() > MAX_BYTES) return false
                    }
                    out.toByteArray()
                }
                install(context, id, bytes)
            } finally {
                connection.disconnect()
            }
        } catch (_: Exception) {
            false
        }
    }
}
