/**
 * @license
 * SPDX-License-Identifier: MIT
 */

// Desktop notifications, through the freedesktop notification service.
//
// GTK itself has no portal for a one-shot banner that works without a
// `GNotification` app id, and the shell has no such id installed. `notify-send`
// is the standard client for `org.freedesktop.Notifications` and ships with
// every desktop that has a notification daemon, so it is the transport: one
// process, no new dependency, and the same banner every other app posts.
//
// The argument list is a PURE function because it is the part a bug hides in:
// a title passed as a flag would be swallowed or rejected, and an empty summary
// makes `notify-send` refuse the notification outright — both look like "the
// feature does nothing".

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::mpsc::{self, Receiver};
use std::sync::OnceLock;

use crate::store::ShellError;
use crate::system::which;

/// The chimes, baked into the binary.
///
/// The Linux shell ships as a bare executable (a tarball, an AppImage, a `.deb`
/// with one binary in it), so there is no reliable place to install a data file
/// that every packaging form keeps. The files are the SAME ones the other shells
/// read from `assets/notification-sound/`; a few tens of KB of mono is cheaper
/// than a fifth copy of the assets that a packager has to remember.
///
/// Two of them, because the console has two cues: a finished run, and an agent
/// blocked on you. One sound for both would erase the distinction the console
/// deliberately draws.
const SOUND: &[u8] = include_bytes!("../../../assets/notification-sound/kabmo_notification.wav");
const ATTENTION_SOUND: &[u8] = include_bytes!("../../../assets/notification-sound/kabmo_attention.wav");
const SOFT_BELL_SOUND: &[u8] = include_bytes!("../../../assets/notification-sound/kabmo_soft_bell.wav");
const BRIGHT_ARPEGGIO_SOUND: &[u8] =
    include_bytes!("../../../assets/notification-sound/kabmo_bright_arpeggio.wav");
const DEEP_SETTLE_SOUND: &[u8] = include_bytes!("../../../assets/notification-sound/kabmo_deep_settle.wav");
const DOUBLE_PULSE_SOUND: &[u8] = include_bytes!("../../../assets/notification-sound/kabmo_double_pulse.wav");
const GLASS_TAP_SOUND: &[u8] = include_bytes!("../../../assets/notification-sound/kabmo_glass_tap.wav");
const WARM_CALL_SOUND: &[u8] = include_bytes!("../../../assets/notification-sound/kabmo_warm_call.wav");
const ECHO_PING_SOUND: &[u8] = include_bytes!("../../../assets/notification-sound/kabmo_echo_ping.wav");
const CLOSING_CHORD_SOUND: &[u8] =
    include_bytes!("../../../assets/notification-sound/kabmo_closing_chord.wav");

/// The file names the daemon is pointed at. Shared with the other shells so the
/// sounds are recognisable in a system's sound settings.
const SOUND_NAME: &str = "kabmo_notification.wav";
const ATTENTION_SOUND_NAME: &str = "kabmo_attention.wav";
const CUSTOM_PREFIX: &str = "custom:";

fn preset_asset(sound: &str, kind: &str) -> (&'static [u8], &'static str) {
    match sound.trim() {
        "classic" => (SOUND, SOUND_NAME),
        "attention" => (ATTENTION_SOUND, ATTENTION_SOUND_NAME),
        "soft-bell" => (SOFT_BELL_SOUND, "kabmo_soft_bell.wav"),
        "bright-arpeggio" => (BRIGHT_ARPEGGIO_SOUND, "kabmo_bright_arpeggio.wav"),
        "deep-settle" => (DEEP_SETTLE_SOUND, "kabmo_deep_settle.wav"),
        "double-pulse" => (DOUBLE_PULSE_SOUND, "kabmo_double_pulse.wav"),
        "glass-tap" => (GLASS_TAP_SOUND, "kabmo_glass_tap.wav"),
        "warm-call" => (WARM_CALL_SOUND, "kabmo_warm_call.wav"),
        "echo-ping" => (ECHO_PING_SOUND, "kabmo_echo_ping.wav"),
        "closing-chord" => (CLOSING_CHORD_SOUND, "kabmo_closing_chord.wav"),
        _ if kind == "ask" => (ATTENTION_SOUND, ATTENTION_SOUND_NAME),
        _ => (SOUND, SOUND_NAME),
    }
}

/// The shared WAV filename for a preset choice; `custom:` choices fall back to
/// the kind's default, as does an unknown id.
pub fn preset_file_name(sound: &str, kind: &str) -> &'static str {
    preset_asset(sound, kind).1
}

fn custom_id(sound: &str) -> Option<&str> {
    sound
        .trim()
        .strip_prefix(CUSTOM_PREFIX)
        .map(str::trim)
        .filter(|id| !id.is_empty())
}

fn safe_id(id: &str) -> String {
    let cleaned: String = id
        .chars()
        .map(|ch| if ch.is_ascii_alphanumeric() || ch == '_' || ch == '-' { ch } else { '_' })
        .take(80)
        .collect();
    if cleaned.is_empty() { "sound".into() } else { cleaned }
}

fn is_wav(bytes: &[u8]) -> bool {
    bytes.len() >= 12 && bytes.starts_with(b"RIFF") && bytes[8..].starts_with(b"WAVE")
}

/// `notify-send`'s argument vector for one notification.
///
/// `sound` is the freedesktop `sound-file` hint: the daemon plays that file
/// instead of its own event sound. Passing it is what makes the banner carry the
/// Kabmo chime — the console stops playing its Web Audio cue inside a shell.
///
/// `suppress_sound` is the other half of the same decision: when the daemon
/// advertises no `sound` capability the shell plays the chime itself, and asks
/// the daemon not to add its own. Sending both a `sound-file` and a suppression
/// would be two sounds for one banner.
pub fn args(title: &str, body: &str, sound: Option<&Path>, suppress_sound: bool) -> Vec<String> {
    let summary = if title.trim().is_empty() {
        crate::APP_NAME
    } else {
        title.trim()
    };
    let mut arguments = vec![
        // The daemon shows these as the notification's application identity and
        // icon; without them every banner says "notify-send" and draws a generic
        // icon.
        format!("--app-name={}", crate::APP_NAME),
        "--icon=kabmo".to_string(),
    ];
    if let Some(sound) = sound {
        arguments.push(format!("--hint=string:sound-file:{}", sound.display()));
    }
    if suppress_sound {
        arguments.push("--hint=boolean:suppress-sound:true".to_string());
    }
    arguments.extend([
        // Stay alive until the user clicks or dismisses: without `--wait` the
        // process exits after posting, so there is nobody left to read the
        // `default` action and the click cannot open its session. `--action`
        // gives the banner its own "Open" button, which is what the click runs.
        "--wait".to_string(),
        "--action=default=Open".to_string(),
        // End of options: a session title that begins with `-` must be a SUMMARY,
        // not a flag (`notify-send --help` would print help instead of posting).
        "--".to_string(),
        summary.to_string(),
        body.to_string(),
    ]);
    arguments
}

/// The daemon's `sound` capability, asked once: it does not change under a
/// running shell, and a notification should not pay for a D-Bus call every time.
///
/// `OnceLock` rather than `LazyLock`: `LazyLock` is Rust 1.80 and this crate's
/// declared floor is 1.75 (`Cargo.toml`), which is the toolchain Ubuntu 22.04
/// ships.
static SOUND_CAPABILITY: OnceLock<Option<bool>> = OnceLock::new();

/// Whether the notification daemon advertises the freedesktop `sound` capability.
///
/// `None` is "could not ask" (no `gdbus`/`dbus-send`, or a failed call): keep
/// the `sound-file` hint, which is what every daemon that plays it needs.
/// `Some(false)` means the daemon will not play the hint, so the shell plays the
/// chime itself and asks the daemon to suppress its own sound.
fn daemon_supports_sound() -> Option<bool> {
    *SOUND_CAPABILITY.get_or_init(query_sound_capability)
}

fn query_sound_capability() -> Option<bool> {
    let output = Command::new("gdbus")
        .args([
            "call",
            "--session",
            "--dest",
            "org.freedesktop.Notifications",
            "--object-path",
            "/org/freedesktop/Notifications",
            "--method",
            "org.freedesktop.Notifications.GetCapabilities",
        ])
        .output()
        .or_else(|_| {
            Command::new("dbus-send")
                .args([
                    "--session",
                    "--print-reply",
                    "--dest=org.freedesktop.Notifications",
                    "/org/freedesktop/Notifications",
                    "org.freedesktop.Notifications.GetCapabilities",
                ])
                .output()
        })
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    if text.trim().is_empty() {
        return None;
    }
    Some(text.contains("'sound'") || text.contains("\"sound\""))
}

/// Play the chime ourselves, for a daemon that advertises no `sound` capability.
///
/// The first player that exists wins; PulseAudio/PipeWire's own clients are
/// preferred over ALSA and ffplay because they go through the session mixer the
/// user actually controls. A missing player is silence, not a failure: the
/// banner has already been posted.
fn play_chime(path: &Path) {
    for player in ["paplay", "pw-play", "aplay", "ffplay"] {
        if which(player).is_none() {
            continue;
        }
        let mut command = Command::new(player);
        if player == "ffplay" {
            command.args(["-nodisp", "-autoexit", "-loglevel", "quiet"]);
        }
        if command.arg(path).spawn().is_ok() {
            return;
        }
    }
}

/// Where the selected chime or uploaded WAV is written for the daemon to read.
///
/// Rewritten only when its bytes differ, so a daemon started before an upgrade
/// cannot keep playing the previous version of the file. `XDG_RUNTIME_DIR` is
/// the user's own runtime directory; the temp dir is the fallback for a session
/// that has none. An invalid or missing upload falls back to the kind's default.
fn sound_file(kind: &str, sound: &str, sound_data: &str) -> Option<PathBuf> {
    let directory = std::env::var_os("XDG_RUNTIME_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir);
    if let Some(id) = custom_id(sound) {
        if let Some(bytes) = crate::base64::decode(sound_data) {
            if is_wav(&bytes) {
                let name = format!("kabmo_custom_{}.wav", safe_id(id));
                return write_sound(&directory, &name, &bytes);
            }
        }
        let (name, bytes) = preset_asset("", kind);
        return write_sound(&directory, name, bytes);
    }
    let (name, bytes) = preset_asset(sound, kind);
    write_sound(&directory, name, bytes)
}

fn write_sound(directory: &Path, name: &str, bytes: &[u8]) -> Option<PathBuf> {
    let path = directory.join(name);
    if std::fs::read(&path).ok().as_deref() == Some(bytes) {
        return Some(path);
    }
    match std::fs::write(&path, bytes) {
        Ok(()) => Some(path),
        Err(error) => {
            // The banner still posts, with the desktop's own sound: a read-only
            // runtime dir must not cost the notification itself.
            eprintln!(
                "[kabmo] notification sound: could not write {}: {error}",
                path.display()
            );
            None
        }
    }
}

/// The script a click runs in the page.
///
/// A session id is opaque, and interpolating it raw would let a quote turn into
/// source. `serde_json` already owns the escaping the bridge uses.
pub fn open_session_script(session_id: &str) -> String {
    let quoted = serde_json::to_string(session_id).unwrap_or_else(|_| "\"\"".into());
    format!("window.__kabmoOpenSession && window.__kabmoOpenSession({quoted})")
}

/// Post one notification and start the wait for a click.
///
/// The returned receiver yields the session id once, when the user chooses the
/// banner's "Open" action. The GTK main loop owns the receiver: a worker thread
/// cannot touch the webview, and the caller polls it from the loop.
///
/// A missing helper is a sentence rather than a crash: the bridge turns it into
/// a logged warning, and the in-app badge is still the record.
pub fn start(
    title: &str,
    body: &str,
    session_id: &str,
    kind: &str,
    sound: &str,
    sound_data: &str,
) -> Result<Receiver<String>, ShellError> {
    if which("notify-send").is_none() {
        return Err(ShellError::new(
            "notify-send is not installed; no desktop notification was sent.",
        ));
    }
    let (sender, receiver) = mpsc::channel();
    let title = title.to_string();
    let body = body.to_string();
    let session = session_id.to_string();
    let sound = sound.to_string();
    let sound_data = sound_data.to_string();
    let kind_owned = kind.to_string();
    std::thread::spawn(move || {
        // Written before `notify-send` receives the hint, and inside the worker
        // so a large custom upload never blocks the GTK main loop.
        let sound = sound_file(&kind_owned, &sound, &sound_data);
        // A daemon that advertises no `sound` capability ignores the
        // `sound-file` hint, so the shell plays the chime and asks the daemon not
        // to add its own. `None` (no `gdbus`/`dbus-send`, or a failed call) keeps
        // the hint: a daemon that could play it still gets the file.
        let supports = daemon_supports_sound();
        let play_ourselves = supports == Some(false);
        if play_ourselves {
            if let Some(path) = sound.as_deref() {
                play_chime(path);
            }
        }
        let hint = if play_ourselves { None } else { sound.as_deref() };
        let Ok(output) = Command::new("notify-send")
            .args(args(&title, &body, hint, play_ourselves))
            .output()
        else {
            return;
        };
        // `--wait` prints the chosen action's id on stdout, one line. Anything
        // else (a dismissal) prints nothing, and the banner is then just gone.
        let clicked = String::from_utf8_lossy(&output.stdout)
            .split_whitespace()
            .any(|word| word == "default");
        if clicked {
            let _ = sender.send(session);
        }
    });
    Ok(receiver)
}
