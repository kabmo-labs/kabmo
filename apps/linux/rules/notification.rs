/**
 * @license
 * SPDX-License-Identifier: MIT
 */

// The argument vector a notification is posted with, and the script its click
// runs.
//
// `notify-send` treats an argument beginning with `-` as an option, refuses a
// notification with an empty summary, and without `--wait` exits before anyone
// can click the action. Every one of those is silent in the app — the banner
// simply never appears, or the click does nothing — so the shapes are pinned.

use kabmo_desktop::notification::{args, open_session_script, preset_file_name};
use std::path::Path;

use crate::support::Runner;

pub fn cases(r: &mut Runner) {
    r.group("notification");
    let sound = Path::new("/run/user/1000/kabmo_notification.wav");
    let ordinary = args("Build", "The run finished.", Some(sound), false);
    r.check(
        "the application identity is stated",
        ordinary.iter().any(|arg| arg == "--app-name=Kabmo"),
    );
    r.check(
        "the icon is stated too, so the banner is not generic",
        ordinary.iter().any(|arg| arg == "--icon=kabmo"),
    );
    r.check(
        "the chime is handed to the daemon as a sound-file hint",
        ordinary
            .iter()
            .any(|arg| arg == "--hint=string:sound-file:/run/user/1000/kabmo_notification.wav"),
    );
    r.check(
        "the chime hint is a HINT, not a summary or a flag",
        ordinary
            .iter()
            .position(|arg| arg.starts_with("--hint="))
            .zip(ordinary.iter().position(|arg| arg == "--"))
            .map(|(hint, terminator)| hint < terminator)
            .unwrap_or(false),
    );
    r.check(
        "a notification with no readable sound file still posts",
        !args("Build", "body", None, false).iter().any(|arg| arg.starts_with("--hint=")),
    );
    let suppressed = args("Build", "body", None, true);
    r.check(
        "a daemon with no sound capability is asked to stay silent",
        suppressed.iter().any(|arg| arg == "--hint=boolean:suppress-sound:true"),
    );
    r.check(
        "the shell never sends both a sound file and a suppression",
        !suppressed.iter().any(|arg| arg.starts_with("--hint=string:sound-file:")),
    );
    r.check(
        "the process waits so a click can be read",
        ordinary.iter().any(|arg| arg == "--wait"),
    );
    r.check(
        "the banner offers an Open action",
        ordinary.iter().any(|arg| arg == "--action=default=Open"),
    );
    r.check(
        "options are terminated before the text",
        ordinary.iter().any(|arg| arg == "--"),
    );
    r.check(
        "the summary and body travel as the last two arguments",
        ordinary.get(ordinary.len() - 2).map(String::as_str) == Some("Build")
            && ordinary.last().map(String::as_str) == Some("The run finished."),
    );

    let untitled = args("   ", "body", None, false);
    r.check(
        "an empty title still has a summary",
        untitled.get(untitled.len() - 2).map(String::as_str) == Some("Kabmo"),
    );

    let flagged = args("  --help  ", "body", None, false);
    r.check(
        "a title is trimmed and cannot be mistaken for a flag",
        flagged.get(flagged.len() - 2).map(String::as_str) == Some("--help")
            && flagged
                .iter()
                .position(|arg| arg == "--")
                .map(|at| at + 1 < flagged.len() - 1)
                .unwrap_or(false),
    );

    r.check(
        "the click script calls the page's opener",
        open_session_script("abc-123")
            == "window.__kabmoOpenSession && window.__kabmoOpenSession(\"abc-123\")",
    );
    r.check(
        "a quote in the session id is escaped, not interpolated",
        open_session_script("a\"b\nc").contains("a\\\"b\\nc"),
    );
    r.check(
        "a selected preset maps to its shared WAV file",
        preset_file_name("soft-bell", "finish") == "kabmo_soft_bell.wav"
            && preset_file_name("glass-tap", "ask") == "kabmo_glass_tap.wav",
    );
    r.check(
        "an unknown choice falls back to the event kind's default",
        preset_file_name("custom:abc", "finish") == "kabmo_notification.wav"
            && preset_file_name("", "ask") == "kabmo_attention.wav",
    );
}
