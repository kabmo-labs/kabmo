package dev.kabmo.shell

/**
 * The page's bottom safe area, forwarded from the window.
 *
 * Android 15 (`targetSdk` 35) forces edge-to-edge, so the WebView draws behind
 * the 3-button navigation bar. Chromium only reports that inset through
 * `env(safe-area-inset-bottom)` from WebView 136; older WebViews answer `0px`
 * while the bar still covers the page's last row — the phone footer's controls
 * were clipped by exactly the navigation-bar height.
 *
 * The shell knows the real inset from `WindowInsets`, so it publishes it as
 * `--kabmo-inset-bottom` on `<html>`. The stylesheet's `--kabmo-safe-bottom`
 * takes `max(env(), forwarded)`, which stays one inset when both sources work
 * and falls back to the shell when the WebView cannot answer.
 *
 * The value is CSS pixels, not Android pixels: the page's layout viewport is in
 * DIPs (`useWideViewPort = false`, see `KabmoWebView`), so it is the physical
 * inset divided by the display density — the same conversion the browser's own
 * `env()` does.
 *
 * Pure Kotlin so the conversion and the script are pinned on the JVM.
 */
object ShellInsets {

    /** The custom property the stylesheet reads. */
    const val BOTTOM_VARIABLE = "--kabmo-inset-bottom"

    /**
     * An Android physical-pixel inset as a CSS length.
     *
     * Rounded to 1/100 px: a density like 2.625 turns most insets into a
     * repeating fraction, and the extra digits would only differ by a subpixel.
     * `null` when density cannot produce a length — no value is better than a
     * guessed one.
     */
    fun cssPx(physicalPx: Int, density: Float): String? {
        if (!(density > 0f)) return null
        val dp = physicalPx.coerceAtLeast(0) / density
        val rounded = Math.round(dp * 100f) / 100f
        val text = if (rounded % 1f == 0f) rounded.toInt().toString() else rounded.toString()
        return "${text}px"
    }

    /**
     * The script that publishes [BOTTOM_VARIABLE], or `""` when there is no
     * usable value.
     *
     * A zero is published, not skipped: Android can change navigation modes
     * (3-button to gesture) without reloading the page, and the previous value
     * must be replaced rather than left behind.
     */
    fun script(physicalPx: Int, density: Float): String {
        val value = cssPx(physicalPx, density) ?: return ""
        return "document.documentElement.style.setProperty('$BOTTOM_VARIABLE','$value');"
    }
}
