package dev.kabmo.shell

import android.Manifest
import android.app.Activity
import android.app.DownloadManager
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.webkit.CookieManager
import android.webkit.MimeTypeMap
import android.webkit.URLUtil
import android.widget.Toast

/**
 * Filename rules for a download the WebView hands to `DownloadManager`.
 *
 * `URLUtil.guessFileName` falls back to the URL's last segment, which is a
 * route name (`export`, an opaque token) rather than the server's
 * `Content-Disposition` name. The server's name still has to survive as ONE
 * path component on every Android file system: separators and the Windows
 * reserved set are refused by MediaStore, and control characters corrupt the
 * saved name. Pure and JVM-tested for the usual reason — a bad name fails
 * silently on a device while the download itself looks successful.
 */
object DownloadNames {
    private const val RESERVED = "\\/:*?\"<>|"

    fun sanitize(suggested: String?, fallback: String = "download"): String {
        val base = (suggested ?: "").split('/', '\\').lastOrNull()?.trim() ?: ""
        val cleaned = buildString(base.length) {
            for (character in base) {
                append(if (character.code < 0x20 || character in RESERVED) '_' else character)
            }
        }.trim()
        if (cleaned.isEmpty() || cleaned == "." || cleaned == "..") return fallback
        return cleaned
    }
}

/**
 * Downloads from the editor and every other console surface.
 *
 * Kabmo serves the file from its own origin, and that origin is authenticated by
 * a `HttpOnly` session cookie — so the request has to be handed to
 * `DownloadManager` with the cookie attached. Without the `Cookie` header the
 * download arrives as the login page, which looks like a corrupt file rather
 * than an authorization failure.
 *
 * The console offers only HTTP URLs now (a `blob:` URL is staged on the server
 * first), because `DownloadManager` cannot fetch a page-owned Blob. A non-http
 * URL is therefore a refusal with a sentence instead of a silent no-op.
 */
object KabmoDownloads {
    /** Request code for the API <= 28 storage prompt; distinct from every other shell prompt. */
    const val REQUEST_STORAGE = 0x4b47

    private data class Pending(
        val url: String,
        val contentDisposition: String?,
        val mimeType: String?,
    )

    private var pending: Pending? = null

    fun start(activity: Activity, url: String, contentDisposition: String?, mimeType: String?) {
        val target = url.trim()
        if (!target.startsWith("http://", ignoreCase = true) &&
            !target.startsWith("https://", ignoreCase = true)
        ) {
            Toast.makeText(activity, R.string.download_not_supported, Toast.LENGTH_SHORT).show()
            return
        }

        // `setDestinationInExternalPublicDir` writes straight into the public
        // Downloads folder, which needs the dangerous storage grant on API <= 28.
        // Declaring it in the manifest is not enough there: a targetSdk 35 app
        // must request it, and without the request `enqueue` fails silently.
        if (needsStoragePermission() &&
            activity.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            pending = Pending(target, contentDisposition, mimeType)
            activity.requestPermissions(
                arrayOf(Manifest.permission.WRITE_EXTERNAL_STORAGE),
                REQUEST_STORAGE,
            )
            return
        }

        enqueue(activity, target, contentDisposition, mimeType)
    }

    /** True on releases where public Downloads still needs `WRITE_EXTERNAL_STORAGE`. */
    internal fun needsStoragePermission(sdk: Int = Build.VERSION.SDK_INT): Boolean =
        sdk <= Build.VERSION_CODES.P

    /** Route the storage prompt's answer back to the queued download. */
    fun onRequestPermissionsResult(
        activity: Activity,
        requestCode: Int,
        grantResults: IntArray,
    ): Boolean {
        if (requestCode != REQUEST_STORAGE) return false
        val queued = pending
        pending = null
        if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
            queued?.let { enqueue(activity, it.url, it.contentDisposition, it.mimeType) }
        } else {
            Toast.makeText(activity, R.string.download_storage_permission, Toast.LENGTH_LONG).show()
        }
        return true
    }

    private fun enqueue(
        activity: Activity,
        url: String,
        contentDisposition: String?,
        mimeType: String?,
    ) {
        try {
            val fileName = DownloadNames.sanitize(URLUtil.guessFileName(url, contentDisposition, mimeType))
            val request = DownloadManager.Request(Uri.parse(url)).apply {
                setTitle(fileName)
                setDescription("Kabmo")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                setMimeType(
                    mimeType?.takeIf { it.isNotBlank() }
                        ?: guessMime(fileName)
                        ?: "application/octet-stream",
                )
                setAllowedOverMetered(true)
                setAllowedOverRoaming(true)

                // The session cookie lives in the WebView's cookie jar, not in the
                // DownloadManager's. `addRequestHeader`, not `setRequestHeader`:
                // DownloadManager has no setter, and an unknown name would not
                // compile.
                CookieManager.getInstance().getCookie(url)?.takeIf { it.isNotBlank() }?.let {
                    addRequestHeader("Cookie", it)
                }
            }

            val manager = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            manager.enqueue(request)
        } catch (_: Exception) {
            Toast.makeText(activity, R.string.download_failed, Toast.LENGTH_LONG).show()
        }
    }

    private fun guessMime(fileName: String): String? =
        MimeTypeMap.getSingleton()
            .getMimeTypeFromExtension(fileName.substringAfterLast('.', "").lowercase())
}
