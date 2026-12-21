/**
 * @license
 * SPDX-License-Identifier: MIT
 */

// The launch overlay: when a progress number may move, and what finishes a load.

use kabmo_desktop::palette::{splash_css, ShellPalette};
use kabmo_desktop::splash::{sentence_for, Failure, Phase, Progress};

use crate::support::Runner;

pub fn cases(r: &mut Runner) {
    r.group("splash progress");
    let mut progress = Progress::connecting();
    r.check(
        "the bar starts indeterminate",
        progress.fraction.is_none() && progress.indeterminate(),
    );
    r.check(
        "the sentence says it is connecting",
        progress.label() == "Connecting to the server…",
    );
    progress = progress.advance(0.0);
    r.check("a 0% tick says nothing", progress.fraction.is_none());
    progress = progress.advance(0.4);
    r.check("real progress is shown", progress.label().contains("40%"));
    r.check("a real tick makes the bar determinate", !progress.indeterminate());
    // A redirect reports 100 then 10; a bar that snapped back reads as a stall.
    progress = progress.advance(1.0).advance(0.1);
    r.check(
        "progress never moves backwards within a load",
        progress.fraction == Some(1.0),
    );
    r.check("100% is not a finish", progress.phase == Phase::Loading);
    // A non-finite report is not progress; `f64::NAN` would poison every later
    // comparison and leave the bar frozen at whatever it last drew.
    r.check(
        "a non-finite report is ignored",
        progress.advance(f64::NAN).fraction == Some(1.0),
    );

    progress = progress.finish();
    r.check(
        "only the load's own end finishes the splash",
        progress.phase == Phase::Finished,
    );
    r.check("a finished splash draws nothing", !progress.visible());
    r.check(
        "a tick after the end is ignored",
        progress.advance(0.5).phase == Phase::Finished,
    );

    // A document can finish loading while its bundle never ran (a stale build's
    // hashed chunk 404s, a MIME mismatch, a crash before the first render); the
    // splash must settle on whether the page answered, not on `Finished` alone.
    r.check(
        "a live page settles the splash to finished",
        Progress::connecting().page_settled(true).phase == Phase::Finished,
    );
    let not_console = Progress::connecting().page_settled(false);
    r.check(
        "a dead page fails with the stale-build reason",
        not_console.phase == Phase::Failed && not_console.failure == Some(Failure::NotConsole),
    );
    let connect_failed = Progress::connecting().failed_because(Failure::Connect);
    r.check(
        "settling does not overwrite a real failure",
        connect_failed.page_settled(true).phase == Phase::Failed
            && connect_failed.page_settled(true).failure == Some(Failure::Connect),
    );
    // A probe's answer may only settle the document it was asked about: a
    // same-document history update must not invalidate it, a real load must.
    let loads = Progress::connecting();
    let probe = loads.probe();
    r.check("a probe is current until a new load begins", loads.is_current(probe));
    let loads = loads.begin_load();
    r.check(
        "a new document load invalidates a probe already in flight",
        !loads.is_current(probe),
    );
    r.check("a probe taken after the load is current", loads.is_current(loads.probe()));

    r.check(
        "the stale-build sentence is the shared wording",
        sentence_for(Failure::NotConsole)
            == "The server answered, but the console did not start. It may be running an older build — restart the server, then Retry.",
    );

    // A failed main-frame load still reports `Finished` for the error page the
    // engine renders; adopting that would hide the explanation behind a blank
    // window.
    let failed = Progress::connecting().advance(0.5).failed_because(Failure::Connect);
    r.check(
        "a failure keeps the reason on screen",
        failed.phase == Phase::Failed && failed.visible(),
    );
    r.check(
        "the failure names what to check",
        failed.label() == sentence_for(Failure::Connect),
    );
    r.check(
        "finishing does not overwrite a failure",
        failed.finish().phase == Phase::Failed,
    );
    r.check(
        "a tick after a failure is ignored",
        failed.advance(0.9).phase == Phase::Failed,
    );
    r.check(
        "each reason has its own sentence",
        [
            sentence_for(Failure::HostLookup),
            sentence_for(Failure::Connect),
            sentence_for(Failure::Timeout),
            sentence_for(Failure::Ssl),
            sentence_for(Failure::NotConsole),
            sentence_for(Failure::Other),
        ]
        .iter()
        .collect::<std::collections::HashSet<_>>()
        .len()
            == 6,
    );

    // The fill's two properties are the ones a toolkit fails at SILENTLY: the
    // widget is allocated the whole window and still paints nothing, or GTK
    // paints the bar in the theme accent. Neither throws, and neither is visible
    // to any phase case above.
    //
    // The colours are the ACTIVE palette's, which is the second half of the same
    // problem: a hardcoded `#FAF8F3` is the default LIGHT palette's paper, so a
    // dark console opened on a paper-white rectangle.
    r.group("splash stylesheet");
    let shipped = ShellPalette::default();
    let shipped_css = splash_css(&shipped);
    r.check(
        "the fill paints the palette's ground, or the page shows through it",
        shipped_css.contains(&format!(
            ".kabmo-splash {{ background-color: {}; }}",
            shipped.canvas
        )),
    );
    r.check(
        "the bar's trough is the palette's, not the theme accent",
        shipped_css.contains(&format!("background-color: {};", shipped.hairline)),
    );
    r.check(
        "the bar's progress is the ink, not the theme accent",
        shipped_css.contains(&format!(
            "progress {{ min-height: 4px; border-radius: 2px; background-color: {};",
            shipped.ink
        )),
    );
    r.check(
        "the sentence is the muted ink, not the platform's label colour",
        shipped_css.contains(&format!(".kabmo-splash label {{ color: {}; }}", shipped.muted)),
    );
    // The actions: a bare `GtkButton` is painted by the theme, so the palette's
    // plates and the theme's gradient removal are the whole reason these rules
    // exist — a retry that reads as a grey system button on the console's paper
    // is the reported defect.
    r.check(
        "the primary action is filled with the ink and labelled in the canvas",
        shipped_css.contains(&format!(
            ".kabmo-splash button.kabmo-primary {{ background-color: {}; color: {}; }}",
            shipped.ink, shipped.canvas
        )),
    );
    r.check(
        "the secondary action is the paper plate with the ink label",
        shipped_css.contains(&format!(
            ".kabmo-splash button.kabmo-secondary {{ background-color: {}; color: {}; }}",
            shipped.paper, shipped.ink
        )),
    );
    r.check(
        "the theme's own button gradient is removed",
        shipped_css.contains("background-image: none;"),
    );
    r.check(
        "both actions share the 8px corner radius",
        shipped_css.contains("border-radius: 8px;") && shipped_css.contains("padding: 6px 16px;"),
    );
    r.check(
        "every rule is scoped to the splash, so no other widget inherits it",
        shipped_css
            .split('}')
            .filter(|rule| rule.contains("background-color") || rule.contains("min-height"))
            .all(|rule| rule.contains(".kabmo-splash")),
    );

    // A dark palette must produce a dark fill. This is the reported bug: the
    // splash was #FAF8F3 on every install, whatever theme the console used.
    let dark = ShellPalette::parse("dark|#21252b|#282c34|#abb2bf|#777c87|#343940|#e06c75")
        .expect("a dark wire parses");
    let dark_css = splash_css(&dark);
    r.check(
        "a dark palette paints a dark fill",
        dark_css.contains(".kabmo-splash { background-color: #21252b; }"),
    );
    r.check(
        "and does not leave the light paper anywhere",
        !dark_css.contains("#f4f1ea") && !dark_css.contains("#faf8f3"),
    );

    r.group("splash reload detection");
    r.check(
        "a reload is the same address on a finished page",
        Progress::is_document_reload(
            Some("http://127.0.0.1:3000/"),
            Some("http://127.0.0.1:3000/"),
            Phase::Finished,
        ),
    );
    r.check(
        "a navigation to another address is not a reload",
        !Progress::is_document_reload(
            Some("http://127.0.0.1:3000/settings"),
            Some("http://127.0.0.1:3000/"),
            Phase::Finished,
        ),
    );
    // The cold start's own `Started` arrives while the view still shows the
    // previous document; treating it as a reload would restart the arm just made.
    r.check(
        "a load that has not finished is never a reload",
        !Progress::is_document_reload(
            Some("http://127.0.0.1:3000/"),
            Some("http://127.0.0.1:3000/"),
            Phase::Connecting,
        ),
    );
    r.check(
        "a missing address is not a reload",
        !Progress::is_document_reload(None, None, Phase::Finished),
    );
}
