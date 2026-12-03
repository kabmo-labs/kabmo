/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The one reader/writer of the session list's page size.
 *
 * The value lives in the `kabmo_settings` blob, but the sidebar is already
 * mounted behind the settings modal, and `appSettings` is a boot-time prop:
 * a saved value would not repaint the open list until a reload. The modal
 * therefore announces the new count through `applySessionListLimit`, and
 * `useSessionListLimit` is the single subscriber — the desktop's two sidebar
 * styles and the phone's drawer all read the same answer.
 *
 * The key and the `SettingsState` field must stay the same string for the
 * modal's write to land on the field it renders, hence the `satisfies`.
 */

import { useState } from 'preact/hooks';
import { readKabmoSetting } from '@/shared/lib/settings/client';
import { useKabmoEvent } from '@/client/hooks/ui/window-event';
import { useShowMore, type ShowMore } from '@/client/hooks/ui/show-more';
import { resolveSessionListLimit } from '@/shared/lib/workspace/session-list-limit';
import type { SettingsState } from '@/shared/types';

export const SESSION_LIST_LIMIT_SETTING_KEY = 'sidebarSessionLimit' satisfies keyof SettingsState;

/** Broadcast on every page-size write. Detail is the resolved count. */
export const SESSION_LIST_LIMIT_CHANGED_EVENT = 'omp:session-list-limit-changed';

/** The stored count, resolved against what this build can draw. */
export function currentSessionListLimit(appSettings?: Record<string, any>): number {
  return resolveSessionListLimit(
    readKabmoSetting<unknown>(SESSION_LIST_LIMIT_SETTING_KEY, appSettings),
  );
}

/**
 * Announce a new count. Called by the settings modal when the value changes;
 * the persisted copy is written by the modal's own `writeKabmoSettings`.
 */
export function applySessionListLimit(value: unknown): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(SESSION_LIST_LIMIT_CHANGED_EVENT, {
      detail: resolveSessionListLimit(value),
    }),
  );
}

/** The page size the session lists should draw, kept live across settings edits. */
export function useSessionListLimit(): number {
  const [limit, setLimit] = useState<number>(currentSessionListLimit);
  useKabmoEvent(SESSION_LIST_LIMIT_CHANGED_EVENT, (event) => {
    setLimit(resolveSessionListLimit((event as CustomEvent<unknown>).detail));
  });
  return limit;
}

/**
 * The session list's pagination window: the same count decides both the first
 * page and every "Show more", because the control promises ONE page size. A
 * separate increment would reveal a number the user never set.
 */
export function useSessionListShowMore(): ShowMore {
  const limit = useSessionListLimit();
  return useShowMore(limit, limit);
}
