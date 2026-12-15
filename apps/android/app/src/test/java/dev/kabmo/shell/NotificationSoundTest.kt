package dev.kabmo.shell

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The channel's sound URI and the channel-per-kind rule, pinned literally.
 *
 * Android accepts a wrong URI without complaining and simply plays no sound, and
 * a channel is the only place a notification's sound can come from on API 26+.
 * Both failures are silent: "the notification makes the wrong noise" has no
 * error to read, so the strings are the contract.
 */
class NotificationSoundTest {

    @Test
    fun theUriNamesThePackageAndTheResourceByName() {
        assertEquals(
            "android.resource://dev.kabmo.shell/raw/kabmo_soft_bell",
            NotificationSound.resourceUri("dev.kabmo.shell", "raw", "kabmo_soft_bell"),
        )
    }

    @Test
    fun anAskGetsItsOwnChannelAndChime() {
        // Two cues, two channels: Android takes a notification's sound from the
        // channel, so "waiting for you" cannot share one with "finished".
        assertEquals(AndroidNotifier.ATTENTION_CHANNEL_ID, NotificationSound.channelFor("ask", "attention"))
        assertEquals(AndroidNotifier.CHANNEL_ID, NotificationSound.channelFor("finish", "classic"))
        assertEquals(AndroidNotifier.CHANNEL_ID, NotificationSound.channelFor("error", "classic"))
        // An older console may send no kind/sound at all; the completion chime is
        // the sane default, never the attention cue.
        assertEquals(AndroidNotifier.CHANNEL_ID, NotificationSound.channelFor("", ""))
    }

    @Test
    fun theTwoChannelsAreDistinct() {
        assertNotEquals(
            "the ask channel is not the agent channel",
            NotificationSound.channelFor("ask", "attention"),
            NotificationSound.channelFor("finish", "classic"),
        )
        assertTrue(NotificationSound.isAttention("ask"))
        assertFalse(NotificationSound.isAttention("error"))
    }

    @Test
    fun selectedPresetsAndUploadsGetTheirOwnChannel() {
        assertEquals("soft-bell", NotificationSound.choiceFor("finish", "soft-bell"))
        assertEquals("glass-tap", NotificationSound.choiceFor("ask", "glass-tap"))
        assertEquals("attention", NotificationSound.choiceFor("ask", "bogus"))
        assertEquals("custom:abc", NotificationSound.choiceFor("finish", "custom:abc"))
        assertEquals("kabmo-done-custom_abc-v2", NotificationSound.channelFor("finish", "custom:abc"))
        assertNotEquals(
            NotificationSound.channelFor("finish", "soft-bell"),
            NotificationSound.channelFor("ask", "soft-bell"),
        )
        assertNotEquals(
            NotificationSound.channelFor("finish", "soft-bell"),
            NotificationSound.channelFor("finish", "deep-settle"),
        )
    }

    @Test
    fun oldChannelsAreDeletedOnUpgrade() {
        assertTrue(NotificationSound.isLegacyChannel("kabmo-agent"))
        assertTrue(NotificationSound.isLegacyChannel("kabmo-agent-v2"))
        assertTrue(NotificationSound.isLegacyChannel("kabmo-attention-v2"))
        assertTrue(NotificationSound.isLegacyChannel("kabmo-done-soft_bell-v1"))
        assertTrue(NotificationSound.isLegacyChannel("kabmo-done-custom_abc-v1"))
        assertFalse(NotificationSound.isLegacyChannel(AndroidNotifier.CHANNEL_ID))
        assertFalse(NotificationSound.isLegacyChannel(AndroidNotifier.ATTENTION_CHANNEL_ID))
        assertFalse(NotificationSound.isLegacyChannel("kabmo-done-soft_bell-v2"))
        assertFalse(NotificationSound.isLegacyChannel("kabmo-watch"))
    }

    @Test
    fun theSchemeTheFrameworkAcceptsUsesResourceTypeAndName() {
        // `android.resource://<authority>/<type>/<name>` keeps pointing at the
        // same raw file when AAPT shifts numeric ids after adding a resource.
        assertEquals(
            "android.resource://dev.kabmo.shell/raw/kabmo_notification",
            NotificationSound.resourceUri("dev.kabmo.shell", "raw", "kabmo_notification"),
        )
    }
}
