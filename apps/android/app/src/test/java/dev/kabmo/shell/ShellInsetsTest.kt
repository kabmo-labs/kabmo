package dev.kabmo.shell

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * The bridge from Android pixels to the CSS inset the page consumes.
 *
 * A wrong conversion is silent: the footer still pads, just by the wrong amount,
 * and it only shows on a real screen. Density 2.625 is the 420 dpi phone in the
 * shell's own measurements, where a 3-button navigation bar is 126 physical
 * pixels and must arrive as the 48 CSS px the page draws with.
 */
class ShellInsetsTest {

    @Test
    fun convertsPhysicalPixelsToCssPixels() {
        assertEquals("48px", ShellInsets.cssPx(126, 2.625f))
        assertEquals("24px", ShellInsets.cssPx(72, 3f))
    }

    @Test
    fun roundsToHundredthsWhenDensityDoesNotDivideEvenly() {
        // 38 / 1.5 is 25.333…; a browser's env() would resolve to 25.33px.
        assertEquals("25.33px", ShellInsets.cssPx(38, 1.5f))
    }

    @Test
    fun publishesTheVariableTheStylesheetReads() {
        assertEquals(
            "document.documentElement.style.setProperty('--kabmo-inset-bottom','48px');",
            ShellInsets.script(126, 2.625f),
        )
    }

    @Test
    fun aClearedInsetPublishesZeroInsteadOfTheOldValue() {
        // Switching 3-button to gesture navigation shrinks the bar without a
        // page reload; the page must lose the padded amount.
        assertEquals(
            "document.documentElement.style.setProperty('--kabmo-inset-bottom','0px');",
            ShellInsets.script(0, 2.625f),
        )
    }

    @Test
    fun anUnusableDensityPublishesNothing() {
        assertNull(ShellInsets.cssPx(48, 0f))
        assertEquals("", ShellInsets.script(48, 0f))
    }
}
