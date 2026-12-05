import Foundation

/// The page's bottom safe area, forwarded from the window.
///
/// iOS is the mobile platform whose WebView normally answers this itself:
/// `ShellWebView` sets `contentInsetAdjustmentBehavior = .never`, and the page
/// declares `viewport-fit=cover`, so `env(safe-area-inset-bottom)` is the home
/// indicator. Forwarding the same value is the fallback the Android shell
/// already needs: one CSS source (`--kabmo-inset-bottom`), and the stylesheet's
/// `--kabmo-safe-bottom` takes `max(env(), forwarded)` — a WebKit regression,
/// or a layout pass that reads the env before the safe area settled, cannot
/// clip the phone footer, and a correct env is never added to again.
///
/// The value is points, which already ARE CSS pixels on iOS; no density
/// division like Android's physical pixels.
///
/// Pure Foundation so `swift run kabmo-shell-tests` can pin it without a
/// simulator or the iOS SDK.
public enum ShellInsets {

  /// The custom property the stylesheet reads.
  public static let bottomVariable = "--kabmo-inset-bottom"

  /// A safe-area length in points as a CSS `px` value.
  ///
  /// Clamped at zero: UIKit reports a negative inset in no documented state,
  /// and a negative CSS padding is invalid. Non-finite input becomes `0px`
  /// rather than `nanpx`, which no browser would parse.
  public static func cssPx(_ points: Double) -> String {
    let clamped = points.isFinite ? max(0, points) : 0
    let rounded = (clamped * 100).rounded() / 100
    if rounded == rounded.rounded() { return "\(Int(rounded))px" }
    return "\(rounded)px"
  }

  /// The script that publishes the inset, including `0px` when there is none.
  public static func script(bottomPoints: Double) -> String {
    "document.documentElement.style.setProperty('\(bottomVariable)','\(cssPx(bottomPoints))');"
  }
}
