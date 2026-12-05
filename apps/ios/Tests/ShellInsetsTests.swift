import Foundation
import KabmoShell

/// The bridge from UIKit points to the CSS inset the page consumes.
///
/// iOS points are already CSS pixels, so there is no density conversion here —
/// the failure this pins is a value a browser refuses (a negative or NaN length)
/// or a script that leaves the previous document's inset behind.
enum ShellInsetsTests {
  static func run() {
    Harness.group("ShellInsets — the bottom safe area")

    Harness.equal("a home indicator is its point value", ShellInsets.cssPx(34), "34px")
    Harness.equal("a fractional inset survives", ShellInsets.cssPx(34.5), "34.5px")
    Harness.equal("hundredths are enough", ShellInsets.cssPx(20.333), "20.33px")
    Harness.equal("no inset is 0px, not an empty string", ShellInsets.cssPx(0), "0px")
    Harness.equal("a negative inset clamps to zero", ShellInsets.cssPx(-3), "0px")
    Harness.equal("NaN cannot become a CSS length", ShellInsets.cssPx(.nan), "0px")
    Harness.equal("infinity cannot become a CSS length", ShellInsets.cssPx(.infinity), "0px")

    Harness.equal(
      "the script writes the variable the stylesheet reads",
      ShellInsets.script(bottomPoints: 34),
      "document.documentElement.style.setProperty('--kabmo-inset-bottom','34px');"
    )

    // A rotation or a home-indicator change must clear the old value; leaving
    // it behind would pad a surface that no longer sits under a bar.
    Harness.equal(
      "a cleared inset publishes zero",
      ShellInsets.script(bottomPoints: 0),
      "document.documentElement.style.setProperty('--kabmo-inset-bottom','0px');"
    )
  }
}
