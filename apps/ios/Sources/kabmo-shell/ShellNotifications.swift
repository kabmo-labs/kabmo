#if canImport(UIKit)
import Foundation
import UIKit
import UserNotifications
import KabmoShell

/**
 The iOS half of the console's system notifications.

 The console decides WHEN one is sent — a Desktop/Mobile master switch plus three
 event preferences, all off by default — and this file only talks to
 `UNUserNotificationCenter`. Permission is asked on `notification_request`,
 which the page sends when a notification preference is switched on, never at
 launch: a fresh install must not be prompted for banners it has not chosen.
 */
enum ShellNotifications {

  /// Ask the user, and answer with the platform's verdict.
  ///
  /// A refusal is a `false`, not an error: the console only needs to know
  /// whether notifications can work, and the in-app badge remains the record
  /// either way.
  static func request(_ completion: @escaping (Bool) -> Void) {
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
      DispatchQueue.main.async { completion(granted) }
    }
  }

  /// The current grant, WITHOUT prompting.
  ///
  /// The page reads this at boot and whenever the Notifications page is focused:
  /// a denied grant means the platform drops every banner and its chime, so the
  /// console must keep its own cue and say that the system is blocking it.
  static func state(_ completion: @escaping (String) -> Void) {
    UNUserNotificationCenter.current().getNotificationSettings { settings in
      let name = NotificationWire.statusName(forRawValue: settings.authorizationStatus.rawValue)
      DispatchQueue.main.async { completion(name) }
    }
  }

  /// Open this app's page in Settings, where the grant is changed.
  static func openSettings() {
    guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
    UIApplication.shared.open(url)
  }

  /// Post one notification, replacing the earlier one with the same tag.
  static func show(
    title: String,
    body: String,
    kind: String,
    tag: String,
    sessionId: String,
    sound: String,
    soundData: String,
    _ completion: @escaping (Result<Void, Error>) -> Void
  ) {
    let content = UNMutableNotificationContent()
    content.title = title.isEmpty ? "Kabmo" : title
    content.body = body
    content.sound = UNNotificationSound(
      named: UNNotificationSoundName(
        soundName(sound: sound, kind: kind, soundData: soundData)
      )
    )
    // A tap has to know WHICH session the banner was about. `userInfo` survives
    // the request and is what `AppDelegate` reads in `didReceive`.
    if !sessionId.isEmpty { content.userInfo = ["sessionId": sessionId] }
    let request = UNNotificationRequest(
      identifier: NotificationWire.identifier(tag: tag),
      content: content,
      // nil trigger: deliver now. The console has already decided this event is
      // worth a banner, and a scheduled delay would report it late.
      trigger: nil
    )
    UNUserNotificationCenter.current().add(request) { error in
      DispatchQueue.main.async {
        if let error {
          completion(.failure(error))
        } else {
          completion(.success(()))
        }
      }
    }
  }

  /// Resolve the selected sound, installing a custom WAV for the system to find.
  private static func soundName(sound: String, kind: String, soundData: String) -> String {
    guard let customId = NotificationWire.customSoundId(sound) else {
      return NotificationWire.soundName(forSound: sound, kind: kind)
    }
    let name = NotificationWire.customSoundName(customId)
    guard let data = Data(base64Encoded: soundData), NotificationWire.isWav(data) else {
      return NotificationWire.soundName(forKind: kind)
    }
    guard installCustomSound(data, name: name) else {
      return NotificationWire.soundName(forKind: kind)
    }
    return name
  }

  /// `UNNotificationSound` looks custom files up in the app's `Library/Sounds`.
  private static func installCustomSound(_ data: Data, name: String) -> Bool {
    let manager = FileManager.default
    guard let library = manager.urls(for: .libraryDirectory, in: .userDomainMask).first else {
      return false
    }
    let directory = library.appendingPathComponent("Sounds", isDirectory: true)
    do {
      try manager.createDirectory(at: directory, withIntermediateDirectories: true)
      let target = directory.appendingPathComponent(name)
      if (try? Data(contentsOf: target)) == data { return true }
      try data.write(to: target, options: .atomic)
      return true
    } catch {
      return false
    }
  }
}
#endif
