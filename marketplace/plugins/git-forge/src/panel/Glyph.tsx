/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The panel's glyphs, inline.
 *
 * The kit has no icon dependency and neither does this plugin: a `lucide-preact`
 * import would bundle a whole icon set for a dozen shapes. Same convention as
 * Kabmo's own `RepoPicker` and the other bundled plugins' icons — geometry inset
 * 2/24 of the box with a 2/24 stroke, so the marks carry the same ink weight as
 * everything beside them. Paint is `currentColor`, so the surrounding text colour
 * is the state.
 *
 * A glyph is never the only carrier of a fact: every state also has its word,
 * and every icon-only control has an `aria-label`. The shapes exist to make a
 * list scannable, not to replace the text a screen reader reads.
 */

/**
 * One glyph. `path` is one `d`, or several — a mark from an icon set that draws
 * it as separate subpaths (lucide's refresh arrow does) keeps that shape, so the
 * plugin's glyph and the host's are the same geometry rather than two drawings
 * that look alike.
 */
export function Glyph({ path, size = 12 }: { path: string | readonly string[]; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      // The host's colour mode paints a glyph by its `lucide-<name>` class —
      // that class is how the app maps a glyph to its hue, or to the signal it
      // stands for (`alert-triangle` red, `circle-check` success). These shapes
      // are lucide's own geometry, so carrying its class is what makes this
      // toolbar take the same colours the built-in panels' icons do.
      class={lucideClassOf(path)}
      aria-hidden="true"
    >
      {(typeof path === 'string' ? [path] : path).map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export const ICON = {
  /** The panel's own mark, matching `icon.svg`. */
  forge: 'M18 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 6a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM13 6h3a2 2 0 0 1 2 2v7M6 9v12',
  // The Files panel's refresh glyph — `RefreshCw` from `lucide-preact`, which
  // the host's own `RefreshButton` draws. Copied as its four subpaths rather
  // than joined into one `d`, because overlapping round caps at the arrow tips
  // composite differently inside one path; a plugin cannot import lucide (the
  // host hands it only its two `@kabmo-labs/*` packages), so the geometry is
  // what is shared.
  refresh: [
    'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8',
    'M21 3v5h-5',
    'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16',
    'M8 16H3v5',
  ],
  back: 'M19 12H5M12 19l-7-7 7-7',
  external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3',
  comment: 'M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.9-.9L3 21l1.9-5a8.4 8.4 0 0 1-.9-3.9 8.5 8.5 0 0 1 8.5-8.5 8.4 8.4 0 0 1 8.5 8z',
  /** An open circle — an issue that is open. */
  issueOpen: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 8v8M8 12h8',
  /** A ticked circle — an issue that is closed. */
  issueClosed: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM8 12l3 3 5-5',
  /** A plain circle — an open change, without the issue's plus. */
  circle: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
  /** A circle with a dash — a draft, which is open but not ready. */
  draft: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9 12h6',
  /** A merge request. */
  pull: 'M6 9v12M6 6a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM13 6h3a2 2 0 0 1 2 2v7',
  /** A tag — a release. */
  release: 'M20.6 13.4 12 22l-9-9V4h9l8.6 8.6a1.4 1.4 0 0 1 0 1.8zM7.5 7.5h.01',
  /** A funnel — "there are filters on". */
  filter: 'M22 3H2l8 9.46V19l4 2v-8.54z',
  /** A magnifier — the search field. */
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  /** A chevron — a disclosure. */
  chevron: 'M6 9l6 6 6-6',
  /** A ticked circle — a passing pipeline. */
  check: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3',
  /** A cross — a failing pipeline, and a close control. */
  cross: 'M18 6 6 18M6 6l12 12',
  /** A clock — a pipeline still running. */
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  /** A dash — a verdict with nothing to say. */
  dash: 'M5 12h14',
  /** A warning triangle — a read that failed. */
  warning: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
  /** An empty tray — a section with nothing in it. */
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z',
  /** A file — one entry of a change. */
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  /** A commit — a dot on a line. */
  commit: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 12h7M15 12h7',
  /** A speech bubble with a plus — "add a comment". */
  commentAdd: 'M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.9-.9L3 21l1.9-5a8.4 8.4 0 0 1-.9-3.9 8.5 8.5 0 0 1 8.5-8.5 8.4 8.4 0 0 1 8.5 8zM12 8v6M9 11h6',
  /** A key — "which credential is in use". */
  key: 'M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3',
  /** A merge arrow — "merge this". */
  merge: 'M8 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 12V3M8 12c6 0 8-3 8-6',
} as const;

/**
 * The lucide icon each shape was copied from, keyed by the path itself.
 *
 * The key is the geometry, not the `ICON` key, so a call site keeps passing
 * `path={ICON.x}` and nothing has to learn a second table. A multi-subpath mark
 * is keyed by its joined subpaths.
 */
const LUCIDE_NAME: Record<string, string> = {
  [ICON.forge]: 'git-fork',
  [ICON.refresh.join('|')]: 'refresh-cw',
  [ICON.back]: 'arrow-left',
  [ICON.external]: 'external-link',
  [ICON.comment]: 'message-square',
  [ICON.issueOpen]: 'circle-plus',
  [ICON.issueClosed]: 'circle-check',
  [ICON.circle]: 'circle',
  [ICON.draft]: 'circle-dashed',
  [ICON.pull]: 'git-pull-request',
  [ICON.release]: 'tag',
  [ICON.filter]: 'filter',
  [ICON.search]: 'search',
  [ICON.chevron]: 'chevron-down',
  [ICON.check]: 'circle-check',
  [ICON.cross]: 'x',
  [ICON.clock]: 'clock',
  [ICON.dash]: 'minus',
  [ICON.warning]: 'alert-triangle',
  [ICON.file]: 'file',
  [ICON.commit]: 'git-commit-vertical',
  [ICON.commentAdd]: 'message-square-plus',
  [ICON.key]: 'key',
  [ICON.merge]: 'git-merge',
};

/** The host's colour-mode key for a glyph, or undefined for an unmapped mark. */
function lucideClassOf(path: string | readonly string[]): string | undefined {
  const name = LUCIDE_NAME[typeof path === 'string' ? path : path.join('|')];
  return name ? `lucide lucide-${name}` : undefined;
}
