import Foundation
import KabmoShell

/// The notification commands' wire.
///
/// The console settles its promise with these exact strings, so a renamed key is
/// silent: the setting reads "on" and the system never shows a banner. The
/// identifier rule is the other half — a tagged notification replaces an earlier
/// one for the same session, and an untagged call must still be unique rather
/// than replacing a stranger's banner.
enum NotificationWireTests {
  static func run() {
    Harness.group("NotificationWire")

    Harness.equal("granted true", NotificationWire.granted(true), "{\"granted\":true}")
    Harness.equal("granted false", NotificationWire.granted(false), "{\"granted\":false}")
    Harness.equal("shown true", NotificationWire.shown(true), "{\"shown\":true}")
    Harness.equal("shown false", NotificationWire.shown(false), "{\"shown\":false}")
    // The grant names travel verbatim: the page acts only on `denied`, and a
    // renamed string would make a blocked app look like a working one.
    Harness.equal(
      "notDetermined is the never-asked state",
      NotificationWire.statusName(forRawValue: 0),
      "notDetermined"
    )
    Harness.equal("denied is the state the page acts on", NotificationWire.statusName(forRawValue: 1), "denied")
    Harness.equal("authorized is granted", NotificationWire.statusName(forRawValue: 2), "granted")
    Harness.equal("provisional still delivers", NotificationWire.statusName(forRawValue: 3), "granted")
    Harness.equal("ephemeral still delivers", NotificationWire.statusName(forRawValue: 4), "granted")
    Harness.equal(
      "an unknown raw value is not a refusal",
      NotificationWire.statusName(forRawValue: 99),
      "unknown"
    )
    Harness.equal(
      "the state answer carries the grant and the settings screen",
      NotificationWire.state("denied"),
      "{\"status\":\"denied\",\"canOpenSettings\":true}"
    )
    // The bundle copies both files from `assets/notification-sound/` under a
    // VERSIONED name; a drift silently substitutes the platform tone. The
    // version is part of the name because the platform caches a failed lookup
    // by name.
    Harness.equal("the completion chime is the shared asset", NotificationWire.notificationSound, "kabmo_notification")
    Harness.equal("the attention chime is the shared asset", NotificationWire.attentionSound, "kabmo_attention")
    Harness.equal(
      "an ask sounds like waiting for you, not like a finished run",
      NotificationWire.soundName(forKind: "ask", version: "0.11.4"),
      "kabmo_attention-0.11.4.wav"
    )
    Harness.equal(
      "a finish plays the completion chime",
      NotificationWire.soundName(forKind: "finish", version: "0.11.4"),
      "kabmo_notification-0.11.4.wav"
    )
    Harness.equal(
      "an error plays the completion chime",
      NotificationWire.soundName(forKind: "error", version: "0.11.4"),
      "kabmo_notification-0.11.4.wav"
    )
    Harness.equal(
      "a console too old to send a kind still gets a chime",
      NotificationWire.soundName(forKind: "", version: "0.11.4"),
      "kabmo_notification-0.11.4.wav"
    )
    Harness.equal(
      "a version with a build suffix stays a file name",
      NotificationWire.soundName(forKind: "finish", version: "0.11.4+build 7"),
      "kabmo_notification-0.11.4_build_7.wav"
    )
    Harness.equal(
      "a process with no bundle asks for the unversioned name",
      NotificationWire.soundName(forKind: "finish", version: ""),
      "kabmo_notification.wav"
    )
    Harness.equal(
      "a selected preset uses its shared WAV asset",
      NotificationWire.soundName(forSound: "soft-bell", kind: "finish", version: "0.11.4"),
      "kabmo_soft_bell-0.11.4.wav"
    )
    Harness.equal(
      "an unknown sound falls back to the event kind's default",
      NotificationWire.soundName(forSound: "bogus", kind: "ask", version: "0.11.4"),
      "kabmo_attention-0.11.4.wav"
    )
    Harness.equal(
      "an uploaded sound keeps its id and WAV extension",
      NotificationWire.soundName(forSound: "custom:snd/1", kind: "finish", version: "0.11.4"),
      "kabmo_custom_snd_1.wav"
    )
    Harness.check(
      "only a RIFF/WAVE payload is accepted as an installed upload",
      NotificationWire.isWav(Data([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]))
        && !NotificationWire.isWav(Data([0x49, 0x44, 0x33, 0, 0, 0]))
    )

    Harness.equal("a tag is the identifier", NotificationWire.identifier(tag: "finish:s1"), "finish:s1")
    Harness.equal(
      "a padded tag is trimmed",
      NotificationWire.identifier(tag: "  ask:s2 \n"),
      "ask:s2"
    )
    let empty = NotificationWire.identifier(tag: "")
    Harness.check("an untagged call still gets an identifier", !empty.isEmpty)
    let other = NotificationWire.identifier(tag: "   ")
    Harness.check("and two untagged calls do not share one", empty != other)

    Harness.equal(
      "the tap script calls the page's opener with a plain id",
      NotificationWire.openSessionScript("abc-123"),
      "window.__kabmoOpenSession && window.__kabmoOpenSession(\"abc-123\")"
    )
    Harness.check(
      "a quote in the id is escaped, not interpolated",
      NotificationWire.openSessionScript("a\"b\nc").contains("a\\\"b\\nc")
    )
  }
}
