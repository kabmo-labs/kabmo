package dev.kabmo.shell

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.w3c.dom.Element
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

/**
 * The manifest facts `DownloadManager` depends on.
 *
 * A plain-http console is the normal install, and `DownloadManager` can queue
 * a request that never completes when the app's own cleartext flag is absent.
 * On API <= 28 the public Downloads destination also needs the storage
 * permission, which must stay capped so newer releases use scoped storage.
 */
class ManifestDownloadsTest {

    private val manifest = parse(File(repoRoot(), "apps/android/app/src/main/AndroidManifest.xml"))

    @Test
    fun cleartextIsDeclaredForDownloadManagerToo() {
        val application = manifest.getElementsByTagName("application").item(0) as Element
        assertEquals("true", application.getAttribute("android:usesCleartextTraffic"))
        assertEquals(
            "@xml/network_security_config",
            application.getAttribute("android:networkSecurityConfig"),
        )
    }

    @Test
    fun storagePermissionIsDeclaredAndCappedAtApi28() {
        val storage = manifest.getElementsByTagName("uses-permission")
            .let { nodes -> (0 until nodes.length).map { nodes.item(it) as Element } }
            .firstOrNull {
                it.getAttribute("android:name") == "android.permission.WRITE_EXTERNAL_STORAGE"
            }
        assertNotNull("WRITE_EXTERNAL_STORAGE must be declared for API <= 28", storage)
        assertTrue(
            "the storage permission must be capped at API 28",
            storage!!.getAttribute("android:maxSdkVersion") == "28",
        )
    }

    private fun parse(file: File): Element {
        val factory = DocumentBuilderFactory.newInstance()
        factory.isNamespaceAware = false
        return factory.newDocumentBuilder().parse(file).documentElement
    }

    private fun repoRoot(): File {
        val cwd = System.getProperty("user.dir") ?: "."
        var dir: File? = File(cwd).absoluteFile
        while (dir != null) {
            if (File(dir, "apps/android/app/src/main/AndroidManifest.xml").isFile) return dir
            dir = dir.parentFile
        }
        throw AssertionError("could not find apps/android/app/src/main/AndroidManifest.xml above $cwd")
    }
}
