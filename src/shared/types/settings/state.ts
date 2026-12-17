import type { ThemePalette } from '@kabmo-labs/kabmo-app-contracts/theme';
import type { ThemeId } from '@/shared/lib/theme/catalog';
import type { ChatWidthMode } from '@/shared/lib/chat/timeline/width-mode';
import type { ToolRenderMode } from '@/shared/lib/chat/timeline/tool-render-mode';
import type { SidebarStyle } from '@/shared/lib/workspace/sidebar-style';
import type { MobilePanelNav, PanelNavStyle } from '@/shared/lib/workspace/panel-nav';
import type { RightSideHiddenScope } from '@/shared/lib/workspace/right-side-hidden';
import type { ComposerStyle } from '@/shared/lib/chat/composer/style';
import type { SurfaceStyle } from '@/shared/lib/theme/surface-style';
import type { BorderStyle } from '@/shared/lib/theme/border-style';
import type { ChromeStyle } from '@/shared/lib/theme/chrome-style';
import type { IconStyle } from '@/shared/lib/theme/icon-style';
import type { TrayIconStyle } from '@/shared/lib/theme/tray-icon-style';
import type { SettingsSection } from '@/shared/lib/settings/sections';
import type { GitIdentity } from '@/shared/lib/git/identity';
import type { DictationConfig } from '@/shared/lib/dictation/settings';
import type { TtsConfig } from '@/shared/lib/tts/settings';
import type { NotificationSoundSettings } from '@/shared/types/settings/sound';
import type { LocaleId } from '@/shared/lib/i18n/locales';
/** Wire protocol for the live agent event stream (chat timeline). */
export type SettingsCategoryId =
  // KABMO
  | 'appearance'
  | 'chats'
  /** Voice: the composer mic (STT) and spoken answers (TTS). One category
   *  because both decide where AUDIO goes, and a reader looking for one
   *  expects the other beside it. */
  | 'voice'
  | 'keyboard'
  | 'notifications'
  | 'usage'
  | 'token-usage'
  | 'budgets' | 'analytics' | 'automation' | 'storage' | 'snippets' | 'approvals' | 'prompt-history'
  /** Panel plugins — Kabmo's own extension surface (marketplaces of
   *  sandboxed panel views). Deliberately NOT under OMP → Plugins, which holds
   *  plugins: these are Kabmo surfaces omp has no concept of. */
  | 'panel-plugins'
  | 'accounts'
  // CONNECT — how a device reaches this install: tunnels, addresses, pairing.
  | 'connect'
  // WORKSPACE
  | 'projects'
  | 'git'
  // OMP
  | 'omp'
  | 'providers'
  | 'agents'
  | 'behavior'
  | 'commands'
  | 'mcp'
  | 'plugins'
  | 'skills'
  | 'skills-catalog'
  | 'secrets'
  // HARNESSES — the agents Kabmo can drive, one PAGE each. Their own group in
  // the sidebar: a different transport and a different config file from omp.
  // Single-harness pages carry a dynamic id (`harness:claude`, from
  // `harness/menu.ts`): the catalog decides which agents exist at runtime.
  | 'harness-index'
  | `harness:${string}`;

export interface SettingsCategoryItem {
  id: SettingsCategoryId;
  label: string;
  iconName: string;
  badge?: string;
  section: SettingsSection;
  description?: string;
}

export interface SettingsState extends NotificationSoundSettings {
  /** Palette id from the theme catalog (`shared/lib/theme/catalog.ts`). A
   *  built-in is the catalog's own union; a user-defined palette carries the
   *  `custom-` prefix and is resolved through the registered table. */
  theme: ThemeId;
  /**
   * Palettes the user defined in Appearance → Palette. They live in the same
   * settings blob as `theme`, so the SSR shell can paint the first frame without
   * a second request, and they are validated before they reach CSS
   * (`shared/lib/theme/custom.ts`).
   */
  customThemes: ThemePalette[];
  /**
   * Font family the code editors are set in (`EDITOR_FONT_FAMILIES` in
   * `shared/lib/code/editor/typography.ts`). The value is a CSS family name the
   * editor puts FIRST in its stack, so a face the device does not have falls
   * through to the bundled Fira Code and then to the generic — a setting that
   * cannot render a broken editor, only a different one.
   */
  editorFont: string;
  /**
   * Colour theme for the code editor, INDEPENDENT of `theme` above.
   *
   * `auto` (the default) keeps the editor on the app palette. Any other value
   * is a Shiki theme id from `EDITOR_THEMES` — the editor then paints its own
   * surface, gutter, selection and tokens while the console around it keeps the
   * app palette. `resolveEditorTheme` treats an id this build no longer ships
   * as `auto`, so a downgrade renders the app palette rather than half a theme.
   */
  editorTheme: string;
  /** Generate a session title from the first run. omp suppresses its
   *  own auto-titling under `--mode rpc-ui` (PI_NO_TITLE), so without this a
   *  Kabmo session keeps its `New Session - <timestamp>` placeholder. Asked
   *  once when the first user message settles, retried once at that run's end;
   *  a later run never re-titles it — and a user-set name is never overwritten. */
  autoSessionTitle: boolean;
  /**
   * How the Source Control panel writes a commit message. `auto` follows the
   * active chat's harness (omp when no chat is open); `omp` always uses omp's
   * tiny role; `harness` pins one ACP agent; `off` hides the action.
   */
  commitMessageMode: 'auto' | 'omp' | 'harness' | 'off';
  /** Harness id for `harness` mode. Empty means none. */
  commitMessageHarness: string;
  /** Optional `provider/model` override. Empty means the target's default. */
  commitMessageModel: string;
  /** Custom prompt template. Empty means the built-in one. */
  commitMessagePrompt: string;
  /** Saved commit identities (name + email). */
  gitIdentities: GitIdentity[];
  /**
   * Whether this client's DESKTOP delivery is on: a browser tab, a PWA, or
   * the desktop shell. Defaults to true because the key postdates the feature —
   * an install that already opted into an event must keep receiving it — and
   * only the literal `false` silences it. Events are gated separately by
   * `notifyOnFinish` / `notifyOnAsk` / `notifyOnError`.
   */
  notifyDesktopEnabled: boolean;
  /** Whether PHONE/TABLET delivery is on. Same default and precedence as `notifyDesktopEnabled`. */
  notifyMobileEnabled: boolean;
  /**
   * System notification when a run finishes. Off by default: a fresh install
   * never asks for notification permission until one of these is turned on.
   * Delivered whether or not Kabmo is the focused window, on every platform
   * whose master switch is on.
   */
  notifyOnFinish: boolean;
  /** System notification when an agent blocks on an ask/approval dialog. */
  notifyOnAsk: boolean;
  /** System notification when a run ends in failure. */
  notifyOnError: boolean;
  /**
   * Whether Kabmo's goal loop runs at all: an independent auditor decides
   * after every finished turn whether the goal continues. Off means a goal
   * still exists (the strip, pause/resume and the objective all work) but
   * nothing advances it on its own.
   */
  goalAuditEnabled: boolean;
  /**
   * Model the goal auditor asks, as `provider/modelId`. Empty means the
   * session's own model — the honest default, since the goal loop is otherwise
   * invisible in a user's provider choice.
   */
  goalAuditModel: string;
  /**
   * Token budget a NEW goal is created with when the composer's dialog leaves
   * the field empty. Null = no budget (the turn ceiling is then the only stop).
   */
  goalDefaultBudget: number | null;
  /**
   * How wide the chat's content column is (`compact` | `wide` | `full` |
   * `custom`). A READING width, not a layout: no mode hides a panel. The
   * PRESET numbers live in `tailwind.css` (`--chat-column-max`); `custom` draws
   * at `chatColumnWidth` below.
   *
   * Global, not per-session: a comfortable line length is a property of the
   * person and the display, not of one conversation, and a per-session value
   * would send every new chat back to the default.
   */
  chatWidthMode: ChatWidthMode;
  /**
   * Pixel width a `custom` column draws at, written by dragging the column's
   * edge. Kept while a preset is active, so picking Custom again restores the
   * width the user dragged instead of a placeholder. Clamped on read
   * (`resolveChatColumnWidth`), because a stored value is untrusted input.
   */
  chatColumnWidth: number;
  /**
   * How a tool call is drawn in the transcript (`card` | `compact` | `trace` |
   * `minimal` | `tui`). A reading style: every mode renders the same call,
   * facts and body — only the frame, density and grouping change. Global, like
   * the chat width, because density is a property of the person and the
   * display.
   */
  toolRenderStyle: ToolRenderMode;
  /**
   * Whether a run's footer carries the collapsed "N files changed" list, read
   * from the session's agent change journal. On by default: the list is the
   * only place the transcript says which files a run touched, and a reader who
   * does not want it can turn it off. Global, like the other transcript
   * presentation choices.
   */
  showChangedFiles: boolean;
  /**
   * Which chrome the session sidebar draws (`classic` | `modern`). A
   * PRESENTATION choice over one data source, not a second sidebar: both styles
   * render the same folders, rows, actions and dialogs.
   *
   * Global and shared by desktop and phone, like the chat width and the tool
   * style — the shape of a list is a property of the person and the display.
   * `classic` is the default so an upgrade rearranges nothing.
   */
  sidebarStyle: SidebarStyle;
  /**
   * How many sessions one workspace lists before its `Show more` control.
   *
   * A COUNT, not a sort: the sort (`omp_sidebar_sort`) decides which sessions
   * fill the window. Global and shared by desktop and phone, like the sidebar
   * style itself — the useful number is a property of the person and the
   * display, not of one conversation. Reads are clamped by
   * `shared/lib/workspace/session-list-limit.ts`.
   */
  sidebarSessionLimit: number;
  /**
   * How the DESKTOP left panel column is navigated (`rail` | `tabs`).
   *
   * A PRESENTATION choice over one catalog: both styles draw the same views and
   * the same bodies. `rail` is the 44px vertical activity bar every install
   * already has; `tabs` is a browser-style strip of opened views over a home
   * page that draws the whole catalog as a card grid.
   *
   * **Independent of `rightPanelNav`**, and desktop-only: the phone's left
   * drawer has its own axis (`mobileLeftPanelNav`), because a drawer is a screen
   * with no rail to put beside it. `rail` is the default so an upgrade
   * rearranges nothing.
   */
  leftPanelNav: PanelNavStyle;
  /**
   * How the DESKTOP right panel column is navigated (`rail` | `tabs`).
   *
   * Independent of `leftPanelNav`: the two columns answer different questions
   * (the left is the session list plus placed panels, the right is a working set
   * the user opens and closes), so a user may want tabs on one and the rail on
   * the other. Desktop-only, like its left counterpart.
   */
  rightPanelNav: PanelNavStyle;
  /**
   * How long the navbar's right-side toggle is remembered (`session` | `global`).
   *
   * `session` (the default) stores the closed side in the chat's own layout, so
   * switching chats restores each one as it was left. `global` stores it in
   * `app_settings` instead: closing the side once keeps it closed in every
   * chat, because the reader's screen does not change with the conversation.
   * Both slots are written on every toggle, so changing the scope never jumps
   * the side to a stale value.
   */
  rightSideHiddenScope: RightSideHiddenScope;
  /**
   * How the PHONE's LEFT drawer navigates its views (`classic` | `tabs`).
   *
   * Independent of `mobileRightPanelNav`, for the same reason the desktop
   * columns are split: the left drawer is the session list plus placed panels,
   * the right is a working set opened and closed all day, so one column's best
   * shape is not the other's. Under `tabs` the session list is the PINNED first
   * chip, exactly as it is on the desktop — a drawer with no way back to another
   * chat is a dead end.
   */
  mobileLeftPanelNav: MobilePanelNav;
  /**
   * How the PHONE's right drawer navigates its views (`classic` | `tabs`).
   *
   * Its own axis, not a reuse of the desktop values: a phone has no rail to put
   * beside a drawer that already is the screen, so the choice is between "every
   * view is a chip" and "the strip holds what is open, over a home page".
   */
  mobileRightPanelNav: MobilePanelNav;
  /**
   * How the chat composer is drawn (`classic` | `calm` | `console` | `stage`).
   * A PRESENTATION choice: every style renders the same controls, and only
   * their ORDER and frame change. The table lives in `shared/lib/chat/composer/style.ts`.
   *
   * Global and shared by desktop and phone, like the chat width and the tool
   * style. `classic` is the default so an upgrade rearranges nothing.
   */
  composerStyle: ComposerStyle;
  /**
   * What the app's surfaces are cut from (`classic` | `glass`). A
   * PRESENTATION choice over one shell: both styles draw the same panels, rows,
   * controls and dialogs, and only the material changes. The table lives in
   * `shared/lib/theme/surface-style.ts`; the pixels are the `[data-surface]`
   * blocks in `tailwind.css`.
   *
   * It reaches the document as `data-surface` on `<html>` because the sidebar,
   * navbar, composer and every modal are separate subtrees — a prop would be one
   * call site each. `classic` is the default so an upgrade restyles nothing.
   */
  surfaceStyle: SurfaceStyle;
  /** How the desktop chrome is arranged (`classic` | `floating`); pixels in `src/client/floating.css`. */
  chromeStyle: ChromeStyle;
  /** How the PHONE chrome is arranged, independent of the desktop. Defaults to `floating`. */
  mobileChromeStyle: ChromeStyle;
  /**
   * How the app's HAIRLINES are drawn (`hairline` | `borderless`). A
   * presentation choice over one shell: both draw the same panels and rows, and
   * `borderless` removes only the 1px rules between layout regions — never a
   * badge's or a control's own edge, a validation colour, a drop zone or a
   * focus ring, because those are facts and affordances rather than decoration.
   * The table lives in `shared/lib/theme/border-style.ts`; the pixels are the
   * `[data-borders="borderless"]` block in `src/client/borders.css`.
   * It reaches the document as `data-borders` on `<html>`: the sidebar, navbar,
   * composer and every modal are separate subtrees. `hairline` is what CSS paints
   * with no attribute.
   */
  borderStyle: BorderStyle;
  /**
   * How EVERY icon is painted (`monochrome` | `color`): functional Lucide
   * glyphs, provider/model marks and file-type marks. `color` gives each glyph
   * its own hue, keeps the palette signals for the ones whose meaning is a
   * signal, and paints brand art in the brand's colour; a colour that would
   * vanish on the active variant falls back to the ink. The rules are
   * `:where()`-wrapped, so a control's own colour still wins.
   *
   * Document attribute `data-icon-style`; see `shared/lib/theme/icon-style.ts`
   * and `shared/lib/icons/icon-paint-css.ts`.
   */
  iconStyle: IconStyle;
  /**
   * How the menu-bar / notification-area icon is painted (`color` |
   * `monochrome`). A separate fact from `iconStyle`: the tray is a SYSTEM
   * surface, and a monochrome menu-bar glyph beside full-colour in-app marks is
   * the macOS convention. Read by the SERVER when it writes the tray config,
   * because the host is a separate process that never sees the page.
   */
  trayIconStyle: TrayIconStyle;
  followUpBehavior: 'queue' | 'steering';
  keybindingSend: 'Enter' | 'Shift + Enter' | 'Ctrl / Cmd + Enter';
  keybindingNewLine: 'Enter' | 'Shift + Enter' | 'Ctrl / Cmd + Enter';
  keybindingSteering: 'Enter' | 'Shift + Enter' | 'Ctrl / Cmd + Enter';
  /**
   * Composer dictation: which engine transcribes the mic, in which language,
   * with which model, and the capture limits. One object because every field is
   * read together by the same hook, and the normaliser in
   * `shared/lib/dictation/settings.ts` is the only place that decides what an
   * absent or hostile value means.
   *
   * The API key is NOT here: this object ships to the browser in the bootstrap,
   * so a credential would be readable by any script on the origin. It lives in
   * `~/.kabmo/dictation.json` (0600) behind its own route.
   */
  dictation: DictationConfig;
  /**
   * Spoken answers: which engine reads the assistant's final text, in which
   * voice, and whether a settled run is read automatically. The API keys are
   * NOT here for the same reason dictation's key is not: the blob ships to the
   * browser. They live in `~/.kabmo/tts.json` (0600) behind their own route.
   */
  tts: TtsConfig;
  uiLocale: LocaleId; // interface language for Kabmo's labels; agent output is untouched
}
