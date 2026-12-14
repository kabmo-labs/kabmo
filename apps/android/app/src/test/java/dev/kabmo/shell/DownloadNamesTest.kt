package dev.kabmo.shell

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The `DownloadManager` filename rules, pinned on the JVM.
 *
 * `URLUtil.guessFileName` can hand back a URL segment or a server name with
 * characters that MediaStore refuses; a silent refusal looks like a download
 * that never happened. The API threshold is pinned here too because the
 * storage prompt on API <= 28 is otherwise only discovered by a user whose
 * download sat in the queue and failed.
 */
class DownloadNamesTest {

    @Test
    fun keepsAnOrdinaryName() {
        assertEquals("kabmo-pairing-qr.png", DownloadNames.sanitize("kabmo-pairing-qr.png"))
        assertEquals("notes.md", DownloadNames.sanitize("notes.md"))
    }

    @Test
    fun aPathCannotEscapeDownloads() {
        assertEquals("authorized_keys", DownloadNames.sanitize("../../.ssh/authorized_keys"))
        assertEquals("file.txt", DownloadNames.sanitize("a\\b\\file.txt"))
    }

    @Test
    fun replacesReservedCharactersAndDropsControls() {
        assertEquals("notes_ draft_.md", DownloadNames.sanitize("notes: draft?.md"))
        assertEquals("a_b.txt", DownloadNames.sanitize("a\u0007b.txt"))
    }

    @Test
    fun fallsBackWhenNothingUsableSurvives() {
        assertEquals("download", DownloadNames.sanitize(null))
        assertEquals("download", DownloadNames.sanitize(""))
        assertEquals("download", DownloadNames.sanitize(".."))
        assertEquals("file", DownloadNames.sanitize("./", "file"))
    }

    @Test
    fun publicDownloadsNeedsStorageOnlyThroughApi28() {
        assertTrue(KabmoDownloads.needsStoragePermission(24))
        assertTrue(KabmoDownloads.needsStoragePermission(28))
        assertFalse(KabmoDownloads.needsStoragePermission(29))
        assertFalse(KabmoDownloads.needsStoragePermission(35))
    }
}
