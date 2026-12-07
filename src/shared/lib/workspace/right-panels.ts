/**
 * Right developer panel catalog: the activity-bar views, the share of the
 * group's available area each one opens at, and the floor at which its content
 * clips.
 *
 * The list lives here rather than in the activity bar component so the layout
 * can key one remembered width per view (`panel-widths.ts`) and validate a
 * stored blob without importing UI. It is also the single source of the views'
 * *order*: the desktop activity bar, the desktop panel stack and the phone's
 * tab bar all render from it, so the two layouts cannot drift apart.
 */
export const RIGHT_PANEL_TYPES = [
  'context',
  'files',
  'search',
  'git',
  // Beside Source Control: a wiki is read off the same remote and the same
  // repo pick, so the two are one pair in the bar rather than one at each end.
  'wiki',
  'terminal',
  'user-browser',
  'browser',
  'usage',
  'todo',
  // Beside Todos: both are the SESSION's own state rather than the working
  // tree's, and both stay reachable for a session running outside every
  // registered workspace.
  'plan',
] as const;

export type RightPanelType = (typeof RIGHT_PANEL_TYPES)[number];

/**
 * The box an activity-bar mark is drawn in, on BOTH layouts.
 *
 * One constant rather than a literal per call site, because the two layouts drew
 * a plugin's mark at different sizes (`size={16}` on the desktop bar, `size={14}`
 * on the phone's tab strip) while every built-in view's icon is `<… size={16} />`
 * in the shared meta table. A plugin's button was therefore 12.5% smaller than
 * its neighbours on the phone, and matching them meant editing two files that had
 * no reason to disagree.
 */
export const PANEL_MARK_SIZE = 16;

/**
 * Share of the group's available area the right panel opens at.
 *
 * ONE default for every view, not a per-view table. The right panel is half of
 * a COUPLED pair with the editor (`panel-widths.ts`): they share a combined
 * budget and each is capped, so the editor's default and this one must sum to
 * the pair's default (0.4 + 0.3 = 0.7). A per-view fraction would break that
 * sum — a 0.6 terminal beside a 0.4 editor is 1.0 — so the views differ only by
 * their remembered width, which a drag still stores per view.
 */
export const DEFAULT_RIGHT_PANEL_FRACTION = 0.3;

/**
 * The view a session that has never picked one opens on.
 *
 * Not read from `app_settings`. Builds that carried a GLOBAL `activeRightPanel`
 * row (the pre-per-session layout wrote that key on every rail click) still have
 * it in `app_settings`, and seeding the per-session slot from it made every NEW
 * chat open whatever panel was last selected anywhere — measured on this
 * machine's database, `activeRightPanel = browser`, so a fresh session drew the
 * Browser Agent instead of Files. A new session starts from this constant; the
 * per-session slot then remembers what the user picks.
 */
export const DEFAULT_RIGHT_PANEL_TYPE: RightPanelType = 'files';

/**
 * Width (px) a view opens at before the group's area has been measured. Kept at
 * the values these views shipped with, so the first paint is unchanged and a
 * window that never reports an area still opens sensibly.
 */
export const DEFAULT_RIGHT_PANEL_WIDTHS: Record<RightPanelType, number> = {
  context: 536,
  files: 268,
  search: 268,
  git: 268,
  terminal: 640,
  'user-browser': 804,
  browser: 804,
  usage: 536,
  todo: 384,
  wiki: 600,
  plan: 600,
};

/**
 * Minimum width (px) each view needs before its toolbar or list breaks.
 *
 * ONE floor for every view. The per-view table this replaced encoded each
 * view's own clipping point (a 200px tree, a 320px shell, a 420px two-column
 * reader), which made the column jump to a different minimum every time the
 * user switched views. A view that needs more room than this asks for it with
 * its `defaultFraction`, and one that is too narrow reflows — the wiki's page
 * list becomes a drill-down, the terminal scrolls — rather than being held off
 * screen by a floor the window may not be able to spare.
 */
export const MIN_RIGHT_PANEL_WIDTHS: Record<RightPanelType, number> = {
  context: 240,
  files: 240,
  search: 240,
  git: 240,
  wiki: 240,
  terminal: 240,
  'user-browser': 240,
  browser: 240,
  usage: 240,
  todo: 240,
  plan: 240,
};

/** Guards a persisted or URL-provided view id before it keys a width. */
export function isRightPanelType(value: unknown): value is RightPanelType {
  return typeof value === 'string' && (RIGHT_PANEL_TYPES as readonly string[]).includes(value);
}
