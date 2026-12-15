package dev.kabmo.shell

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException

/**
 * Read-only access to cached uploaded sounds for the notification service.
 *
 * The provider is not exported; [NotificationPoster] grants the system packages
 * temporary read permission for the exact URI used by a channel.
 */
class NotificationSoundProvider : ContentProvider() {

    companion object {
        const val AUTHORITY = "dev.kabmo.shell.notification-sounds"
    }

    override fun onCreate(): Boolean = true

    override fun getType(uri: Uri): String = "audio/wav"

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        if (mode != "r") throw FileNotFoundException("Notification sounds are read-only.")
        val file = resolve(uri) ?: throw FileNotFoundException("Notification sound not found.")
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?,
    ): Cursor {
        val columns = projection ?: arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        val cursor = MatrixCursor(columns)
        val file = resolve(uri)
        if (file != null) {
            val row = columns.map { column ->
                when (column) {
                    OpenableColumns.DISPLAY_NAME -> file.name
                    OpenableColumns.SIZE -> file.length()
                    else -> null
                }
            }.toTypedArray()
            cursor.addRow(row)
        }
        return cursor
    }

    private fun resolve(uri: Uri): File? {
        val segment = uri.lastPathSegment ?: return null
        if (!segment.endsWith(".wav")) return null
        val key = segment.removeSuffix(".wav")
        if (key.isEmpty() || key.any { !(it.isLetterOrDigit() || it == '_' || it == '-') }) return null
        val context = context ?: return null
        val directory = File(context.filesDir, "notification_sounds")
        val file = File(directory, segment)
        if (!file.isFile) return null
        return if (file.canonicalPath.startsWith(directory.canonicalPath + File.separator)) file else null
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? =
        throw UnsupportedOperationException("Notification sounds are read-only.")

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int =
        throw UnsupportedOperationException("Notification sounds are read-only.")

    override fun update(
        uri: Uri,
        values: ContentValues?,
        selection: String?,
        selectionArgs: Array<out String>?,
    ): Int = throw UnsupportedOperationException("Notification sounds are read-only.")
}
