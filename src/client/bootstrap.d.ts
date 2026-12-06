import type { ThemePalette } from '@kabmo-labs/kabmo-app-contracts/theme';
import type { AccountSummary } from '@kabmo-labs/kabmo-auth/account';

export interface KabmoBootstrap {
  initialIsMobile: boolean;
  appSettings: Record<string, unknown>;
  /**
   * The user palettes, present even for an unauthenticated visitor.
   *
   * They are presentation, like the palette id itself: without them the login
   * screen is served in a custom theme and the client then resolves that id to
   * the shipped default, repainting the page one frame later. They carry eight
   * colours and a name, never a stored preference.
   */
  customThemes?: ThemePalette[];
  /**
   * Whether the serving Kabmo runs in production (`NODE_ENV=production`).
   * Gates development-only chrome (the desktop ⇄ mobile layout switch).
   */
  production?: boolean;
  /**
   * Whether this request carried a valid session. `false` means the shell was
   * served to an unauthenticated visitor: `appSettings` is empty and the client
   * renders the login screen instead of the app.
   */
  authenticated?: boolean;
  /**
   * Whether the SERVING instance requires a password at all.
   *
   * Distinct from `authenticated`: that one says "this browser has a session",
   * this one says "there is a session to have". A Kabmo running open answers
   * `authenticated: true` for everyone, so it cannot be used to decide whether a
   * sign-out control makes sense — measured, the navbar drew no lock at all
   * while this fact was missing, and the only way to ask was a second request.
   */
  authEnabled?: boolean;
  /** The account this session belongs to, when authenticated. */
  account?: AccountSummary | null;
  /** How many sign-in accounts exist; drives the footer's version placement. */
  accountCount?: number;
  /** The roster the footer's account switcher lists, current account included. */
  accounts?: AccountSummary[];
  /**
   * The Android shell's version, when this page was requested by the APK
   * (`KabmoAndroid/<version>` in the User-Agent). Null in every browser.
   *
   * The sidebar uses it to decide whether an UPDATE applies — this install is
   * behind the published APK.
   */
  shellVersion?: string | null;
  /**
   * The iOS shell's version, when this page was requested by the IPA
   * (`KabmoIOS/<version>` in the User-Agent). Null in every browser.
   *
   * A separate field from `shellVersion` rather than one "shell version",
   * because the two shells are two different artifacts on two different release
   * tracks: an APK update is an `.apk` download, an IPA update is an App Store
   * or TestFlight page. Folding them would let one shell's version be compared
   * against the other's published artifact.
   */
  iosShellVersion?: string | null;
  /**
   * Whether this request came from an Android device at all — the app, or a
   * browser running on it.
   *
   * The wider fact, and it exists for the INSTALL offer: a reader on Chrome or
   * Brave for Android carries no shell token, so `shellVersion` alone cannot
   * tell them from a desktop where an APK is useless.
   */
  isAndroid?: boolean;
  /**
   * The session this install opened last, when it still exists.
   *
   * Keyed by the request's `kabmo_client` cookie, so a phone and a desktop
   * pointed at one console keep separate pointers. The native shells load the
   * console with no query, so this is what lets a cold start select the previous
   * chat in its FIRST render instead of painting the empty workspace and
   * navigating afterwards. A browser ignores it (its landing stays), and an
   * unauthenticated request carries `null`.
   */
  lastOpenedSessionId?: string | null;
}

declare global {
  interface Window {
    __OMP_BOOTSTRAP__?: KabmoBootstrap;
  }
}

export {};
