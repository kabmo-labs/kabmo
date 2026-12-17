import { useEffect, useRef, useState } from 'preact/hooks';
import type { SettingsCategoryId, SettingsState } from '@/shared/types';
import { mergeKabmoSettings } from '@/shared/lib/settings/client';
import { diffSettings } from '@/shared/lib/settings/diff';
import { DEFAULT_SETTINGS } from '@/shared/lib/settings/defaults';
import { normalizeStoredThemeId, sanitizeCustomThemes } from '@/shared/lib/theme/custom';
import { useKabmoSettingsWriter } from '@/client/hooks/settings/use-kabmo-setting';
import { useReloadOmpEngine } from '@/client/hooks/settings/reload-engine';
import { useRestartKabmo } from '@/client/hooks/settings/restart-kabmo';
import { applySettingsSideEffects } from '@/client/components/settings/apply-side-effects';
import { useKabmoEvent } from '@/client/hooks/ui/window-event';
import { useToasts } from '@/client/hooks/ui/toasts';
import { useDialogBehaviour } from '@/client/hooks/ui/dialog-behaviour';
import { SettingsSidebar, settingsCategoriesFor, localizeSettingsCategory } from '@/client/components/settings/Sidebar';
import { useT } from '@/client/hooks/ui/locale';
import { useHarnesses } from '@/client/hooks/models/use-harnesses';
import { CategoryContent } from '@/client/components/settings/category-content';
import type { CatalogTab } from '@/client/components/settings/categories/SkillCatalogSettings';
import { SettingsBand } from '@/client/components/settings/Band';
import { SAFE_BOTTOM } from '@/client/lib/ui/safe-area';
import { SettingsDrillProvider, useSettingsDrillState } from '@/client/components/settings/drill';

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCategory?: SettingsCategoryId;
  appSettings?: Record<string, any>;
  autoOpenAddProvider?: boolean;
  /** The lazy boundary is animating the sheet out; keep the frame painted. */
  leaving?: boolean;
}

export function SettingsModal({ 
  isOpen, 
  onClose, 
  initialCategory = 'appearance',
  appSettings = {},
  autoOpenAddProvider = false,
  leaving = false,
}: SettingsModalProps) {
  const [activeCategory, setActiveCategory] = useState<SettingsCategoryId>(initialCategory);
  // Which catalog tab a navigation asked for; the catalog itself owns the state
  // once it is mounted, so this only seeds the mount.
  const [catalogTab, setCatalogTab] = useState<CatalogTab>('browse');
  const [autoOpenAdd, setAutoOpenAdd] = useState(autoOpenAddProvider);
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileDrilled, setIsMobileDrilled] = useState(false);
  // What the sheet's one band says on a phone: a category registers its drilled
  // pane here instead of drawing a bar of its own.
  const { register: registerDrill, drill } = useSettingsDrillState();
  const writeKabmoSettings = useKabmoSettingsWriter();
  const { isReloading, reload: reloadEngine } = useReloadOmpEngine();
  const { isRestarting, restart: restartKabmo } = useRestartKabmo();

  const { pushToast: showToast } = useToasts();
  const t = useT();

  // The roster, for the drawer and for the page being drawn. A harness the user
  // switched off has no menu row AND no page: leaving the page reachable from a
  // stale `activeCategory` would show a card for an agent that is not in the
  // roster any more.
  const { harnesses } = useHarnesses();
  const disabledHarnesses = harnesses
    .filter((entry) => !entry.builtIn && !entry.enabled)
    .map((entry) => entry.id);

  const [settings, setSettings] = useState<SettingsState>(() => {
    const merged = mergeKabmoSettings(DEFAULT_SETTINGS, appSettings);
    // A stored palette written by another build (or a raw API call) is the
    // boundary value: normalise it before the editor can re-save it.
    const customThemes = sanitizeCustomThemes(merged.customThemes);
    return { ...merged, customThemes, theme: normalizeStoredThemeId(merged.theme, customThemes) };
  });

  // The sheet is a dialog: it carries the role, traps Tab, closes on Escape and
  // returns focus to the Settings button. Measured before this, focus stayed on
  // `<body>` when it opened and the first Tab went to the page behind the veil.
  // Focus lands on the search field, which is the first control in BOTH layouts
  // and is the fastest way to the category the user came for.
  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialogBehaviour(panelRef, { open: isOpen, onClose });

  useEffect(() => {
    if (isOpen) {
      setActiveCategory(initialCategory);
      setAutoOpenAdd(autoOpenAddProvider);
      // `autoOpenAdd` asks for the provider dialog, which a category renders
      // inside its own detail pane. On a phone the modal would otherwise open
      // inside a `display: none` subtree and never be seen, so the request also
      // lands the user on the category screen it belongs to.
      setIsMobileDrilled(autoOpenAddProvider);
      setSearchQuery('');
    }
  }, [isOpen, initialCategory, autoOpenAddProvider]);

  // Global event listener for direct trigger
  useKabmoEvent('omp:open-settings', (e) => {
    const customEvent = e as CustomEvent<{ category?: SettingsCategoryId; autoOpenAdd?: boolean }>;
    if (customEvent.detail?.category) {
      setActiveCategory(customEvent.detail.category);
    }
    if (customEvent.detail?.autoOpenAdd) {
      setAutoOpenAdd(true);
    }
  });

  const handleUpdateSettings = (updater: Partial<SettingsState> | ((prev: SettingsState) => SettingsState)) => {
    setSettings(prev => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      // Every visual consequence of this edit, applied now: the open surfaces
      // subscribe rather than re-reading the boot-time `appSettings` prop.
      applySettingsSideEffects(prev, next);
      // Only the keys this update actually touched are persisted. The modal
      // holds a full `SettingsState` snapshot taken when it opened, so writing
      // the whole object back would also republish every value it read at that
      // moment — a tab left open across an external change (another tab, a
      // `curl` to /api/settings) would silently revert it on the next unrelated
      // toggle. `theme` in particular is written by the appearance picker and
      // read by the SSR shell, so the stale copy is not just cosmetic.
      writeKabmoSettings(diffSettings(prev, next, updater));
      return next;
    });
    showToast(t('settings.saved'), 'success');
  };

  const handleReloadOmp = async () => {
    const outcome = await reloadEngine();
    showToast(outcome.message, outcome.ok ? 'success' : 'error');
  };

  const handleRestartKabmo = async () => {
    const outcome = await restartKabmo();
    // A successful restart navigates, so this toast is only ever seen when the
    // replacement could not be reached or the instance refused the restart —
    // both of which the user has to act on.
    showToast(outcome.message, outcome.ok ? 'success' : 'error');
  };

  const handleSelectCategory = (catId: SettingsCategoryId) => {
    setActiveCategory(catId);
    setIsMobileDrilled(true);
  };

  if (!isOpen) return null;

  // The roster's own list: a user-added harness has a page but no entry in the
  // build's static table, so the header would otherwise fall back to Appearance.
  const categories = settingsCategoriesFor(harnesses.map((entry) => entry.id));
  const currentCategoryDef = localizeSettingsCategory(
    categories.find(c => c.id === activeCategory) || categories[0],
    t,
  );

  return (
    <div
      data-mobile-settings=""
      className={`fixed inset-0 modal-scrim backdrop-blur-[2px] z-50 flex items-center justify-center p-0 md:p-6 ${leaving ? 'presence-leaving' : 'presence-fade'}`}
      data-presence={leaving ? 'leaving' : 'open'}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        data-mobile-settings-card=""
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        tabIndex={-1}
        className={`glass-overlay relative bg-paper border border-ink/15 md:rounded-2xl shadow-2xl w-full h-full md:max-w-5xl lg:max-w-6xl xl:max-w-[1280px] md:h-[min(90vh,900px)] md:max-h-[92vh] flex flex-col md:flex-row overflow-hidden text-ink ${leaving ? '' : 'presence-enter'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <SettingsDrillProvider register={registerDrill}>
        {/* DESKTOP VIEW: 2-Column Split */}
        <div className="hidden md:flex w-72 flex-shrink-0 h-full">
          <SettingsSidebar
            activeCategory={activeCategory}
            onSelectCategory={(catId) => setActiveCategory(catId)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onReloadOmp={handleReloadOmp}
            isReloading={isReloading}
            onRestartKabmo={handleRestartKabmo}
            isRestarting={isRestarting}
            disabledHarnesses={disabledHarnesses}
            categories={categories}
            className="w-full"
          />
        </div>

        {/* THE PHONE'S ONE BAND. It used to be drawn three times (the sheet's
            bar, the master/detail back bar, the group band — measured 64 + 35 +
            64px), and two of the three were a back control. It now names
            whatever screen is up: "Settings" at the root, the category once
            opened, and the drilled pane's own label when a category registers
            one (`settings/drill.tsx`). The back control appears only when there
            is somewhere to go. */}
        <div data-mobile-settings-band="" className="md:hidden flex-shrink-0 bg-canvas">
          <SettingsBand
            root={!isMobileDrilled || drill === null}
            label={!isMobileDrilled ? t('settings.title') : drill?.label ?? currentCategoryDef.label}
            {...(!isMobileDrilled
              ? {}
              : { description: drill?.description ?? currentCategoryDef.description })}
            {...(isMobileDrilled
              ? {
                  onBack: drill?.back ?? (() => setIsMobileDrilled(false)),
                  backLabel: drill?.backLabel ?? t('settings.backToCategories'),
                }
              : {})}
            onClose={onClose}
          />
        </div>

        {/* DESKTOP & MOBILE DETAIL VIEW. On a phone this is ONE screen under
            that band; on a desktop the band is the detail column's own, naming
            the category (both panes are visible, so there is no screen to
            leave). */}
        <div data-mobile-settings-detail="" className={`flex-1 flex-col h-full overflow-hidden min-w-0 ${isMobileDrilled ? 'flex' : 'hidden md:flex'}`}>
          <div className="hidden md:block flex-shrink-0">
            <SettingsBand
              label={currentCategoryDef.label}
              description={currentCategoryDef.description}
              onClose={onClose}
            />
          </div>

          {/* Scrollable Settings Body - Full Width across all categories */}
          {/* The categories that are two panes (or full-bleed) own their own
              padding: the master/detail shell draws the list edge-to-edge, so a
              padding here would inset only the detail pane. */}
          <div
            className={`flex-1 scrollbar-overlay-container w-full ${['appearance', 'voice', 'projects', 'providers', 'agents', 'behavior', 'commands', 'mcp', 'plugins', 'skills', 'skills-catalog', 'usage', 'panel-plugins', 'chats'].includes(activeCategory) ? 'p-0 flex flex-col' : 'p-6 md:p-8 flex flex-col'}`}
            style={{ paddingBottom: `var(--mobile-settings-content-inset, ${SAFE_BOTTOM})` }}
          >
            <div className="w-full h-full flex-1 flex flex-col">
              <CategoryContent
                category={activeCategory}
                settings={settings}
                onUpdate={handleUpdateSettings}
                autoOpenAdd={autoOpenAdd}
                onAddModalClose={() => setAutoOpenAdd(false)}
                catalogTab={catalogTab}
                onNavigateToCatalog={(tab) => {
                  setCatalogTab(tab ?? 'browse');
                  setActiveCategory('skills-catalog');
                }}
              />
            </div>
          </div>
        </div>

        {/* MOBILE CATEGORY LIST VIEW (When not drilled into detail). Under the
            same one band, so the root screen is a list, not a second header. */}
        <div data-mobile-settings-list="" className={`flex-1 flex-col h-full bg-canvas md:hidden min-h-0 ${isMobileDrilled ? 'hidden' : 'flex'}`}>
          <div
            className="flex-1 overflow-hidden"
            style={{ paddingBottom: `var(--mobile-settings-content-inset, ${SAFE_BOTTOM})` }}
          >
            <SettingsSidebar
              activeCategory={activeCategory}
              onSelectCategory={handleSelectCategory}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onReloadOmp={handleReloadOmp}
              isReloading={isReloading}
              onRestartKabmo={handleRestartKabmo}
              isRestarting={isRestarting}
              disabledHarnesses={disabledHarnesses}
              className="w-full border-r-0"
            />
          </div>
        </div>
        </SettingsDrillProvider>
      </div>
    </div>
  );
}
