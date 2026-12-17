# UI localization (Indonesian first)

Research, 2026-12-16. Question: every label, hint, error sentence and settings page is
English and hardcoded in TSX/server modules, while `DESIGN.md` §6 states "One language:
English." Can Kabmo add a locale setting and a message catalog with Indonesian as the
first additional locale without making server sentences and plugin UIs drift into a second
copy of the product?

Status: **partial** — message catalog, typed id catalog, locale setting, html lang, language picker, settings sidebar/modal categories localized; remaining app surfaces and server error codes are owed (2026-12-17).

## 1. What exists today

| Piece | Evidence | Notes |
|---|---|---|
| Design rule | `DESIGN.md` §6 | UI text, `aria-label`s and `title`s are English; no em dashes; states name cause and next action |
| UI strings | `src/client/components/**`, `src/client/hooks/**` | mostly inline literals; no message catalog or `t()` call anywhere |
| Server sentences | e.g. `src/server/routes/*` error bodies | surfaced verbatim by callers, often naming the missing field or refusal reason |
| Locale-aware code | `src/client/components/settings/categories/usage-settings/format.ts` | uses `Intl` formatting for dates/numbers in the usage table (comments note ICU locale data) |
| Settings | `src/client/components/settings/Sidebar.tsx` (`SETTINGS_CATEGORIES`), `src/shared/lib/settings/*` | per-install persisted settings; no locale key |
| Plugins | `packages/kabmo-sdk`, `marketplace/plugins/*` | plugin bundles ship their own English strings; host has no i18n contract for them |

There is no i18n dependency, no string extraction, and no locale preference. The design
rule is explicit, so this milestone must include a deliberate amendment to `DESIGN.md` §6
(English remains the default and source language; another locale is an opt-in preference),
not silently contradict it.

## 2. Architecture proposal

- **Message catalog** under `src/shared/lib/i18n/`:
  - `messages/en.ts` as the source of truth (typed keys, exported const object) and
    `messages/id.ts` typed against the same shape, so a missing Indonesian key is a
    compile error or falls back to English and is reported by a test.
  - A `t(key, params?)` pure helper with interpolation (`{name}`) and a small number of
    plural helpers only where English/Indonesian grammar needs it (Indonesian generally
    has no plural inflection, but counts still need parameter placement).
  - Server/shared messages that are rules, not "UI copy", may remain keys resolved on the
    client: return a stable `code` plus params from routes and map to localized sentences
    in one client layer. Do not translate raw server prose by string replacement.
- **Locale state**: `app_settings` key (e.g. `uiLocale`, default `en`), exposed through the
  existing bootstrap/settings paths; `<html lang>` updated from it. Appearance settings
  gains a language picker (searchable list even if short, with future locales) and a note
  that plugins provide their own strings.
- **Formatting**: route dates/numbers/times through shared `Intl` helpers using the active
  locale where display is user-facing; keep machine formats (session ids, timestamps in
  payloads, filenames, code, terminal) locale-independent. The usage page's existing
  formatter is the seed.
- **Server-side text**: CLI output stays English in v1 unless the CLI reads the same
  preference; server logs stay English (operators/tools read them). Only text rendered in
  the console is localized.
- **Document handling / markdown**: content is user/agent text and never translated;
  control labels around viewers (reload, save, conflict strips, dialogs) are localized.
  ARIA labels, titles and empty states are message keys, not afterthoughts.

## 3. Phasing (keep the diff reviewable)

1. **Phase 0 — rules and inventory**: amend `DESIGN.md` §6; add the catalog, `t()`,
   locale setting, `<html lang>` and one fully converted feature (Settings → Appearance)
   as the reference; add a test that the two catalogs have identical keys and no empty
   values. Inventory string counts per feature to size later phases.
2. **Phase 1 — shell and core workflow**: sidebar, headers, composer, timeline controls,
   dialogs, Files/Search/Git/Terminal panel chrome, notifications settings. Both desktop
   and phone surfaces share the same keys.
3. **Phase 2 — settings and errors**: all settings categories; convert route error
   `code` + params where a user-facing sentence is needed; keep refusal tests asserting
   the code and the English default sentence.
4. **Phase 3 — plugins (optional contract)**: expose a locale/lookup in `kabmo-ui` or a
   documented convention; plugin bundles opt in; never auto-translate third-party strings.

## 4. Risks and non-goals

- **Scope**: hundreds of strings across a large Preact app; Phase 1 must not become a
  rewrite. Use the catalog in new/changed code immediately and migrate by feature.
- **Layout**: Indonesian labels are often longer/shorter than English. Verify dense
  controls, phone drawers, tab strips and truncation at both locales; chips and buttons
  must not overflow. Use CSS that tolerates growth and test screenshots at phone and
  desktop widths.
- **Tests**: existing tests assert English text by design. Keep English as the default
  test locale; add targeted Indonesian tests for lookup/fallback rather than updating
  every assertion. Any test that breaks must be updated to assert keys or default copy
  deliberately.
- **Rule tension**: `DESIGN.md` §6 forbids a second copy of a fact; this milestone changes
  the rule to "English is the source/default and UI copy lives in the message catalog;
  locales are data". Record the decision in the milestone and the wiki.
- **Non-goals**: translating agent output, translating CLI/logs, RTL/bidi layout, full
  plural-rule engine, machine translation pipelines.

## 5. Verification plan

1. Catalog tests: key parity en/id, interpolation params, fallback when a key is missing
   (should fail tests, not be silent at runtime), no raw `t()` key rendered.
2. Locale preference test: switching updates `<html lang>` and re-renders without reload;
   persisted across reload and phone layout.
3. Overflow/density check at 320/390px phone and desktop default widths for the converted
   Phase 1 surfaces, with long Indonesian labels (e.g. settings phrases).
4. Smoke both layouts in `en` and `id`: sidebar, composer, a settings page, an error
   refusal, notification settings, aria labels present.
5. Regression: English default snapshots/assertions unchanged; plugins still render their
   own strings.

## 6. Recommendation

Treat localization as a data-driven catalog with English as source, amend the design rule
explicitly, and migrate by feature instead of a big-bang string sweep. Indonesian is the
first translated locale; structure keys so future locales need no component changes.
