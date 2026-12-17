import type { LucideIcon } from 'lucide-preact';
import { AudioLines, BarChart3, Bell, BookOpen, Bot, Boxes, Cloud, Coins, Cpu, FolderGit, GitBranch, History, KeyRound, Keyboard, Library, MessageSquare, Palette, Plug, Power, Puzzle, Radio, RefreshCw, Search, Sliders, Terminal, Users, Waypoints, X } from 'lucide-preact';
import { HarnessGlyph } from '@/client/components/common/harness-glyph';
import type { SettingsCategoryId } from '@/shared/types';
import { SETTINGS_SECTIONS, type SettingsSection } from '@/shared/lib/settings/sections';
import { harnessMenuEntries } from '@/shared/lib/harness/menu';
import { SETTINGS_BAND, SETTINGS_BAND_HEIGHT } from '@/client/components/settings/pane-header';
import { useT, type Translator } from '@/client/hooks/ui/locale';
import type { MessageKey } from '@/shared/lib/i18n';

export interface CategoryDef {
  id: SettingsCategoryId;
  label: string;
  icon: LucideIcon;
  section: SettingsSection;
  /** The AGENT this entry is a page for, when it is one. Its row then draws the
   *  vendor's own mark instead of a lucide shape — the sidebar is where a reader
   *  identifies an agent by its logo everywhere else in the app, and a generic
   *  `Waypoints` glyph beside "claude" is a shape nobody recognises. */
  harness?: string;
  badge?: string;
  description: string;
}

export const SETTINGS_CATEGORIES: CategoryDef[] = [
  // KABMO
  { id: 'appearance', label: 'Appearance', icon: Palette, section: 'KABMO', description: 'Palette, shell layout, icons, and the code editor’s face, theme and behaviour.' },
  { id: 'chats', label: 'Chats', icon: MessageSquare, section: 'KABMO', description: 'Chat width, composer style, tool call rendering, session titles, and goal mode.' },
  { id: 'voice', label: 'Voice', icon: AudioLines, section: 'KABMO', description: 'The composer mic (speech to text) and spoken answers (text to speech): engines, voices, keys and autoplay.' },
  { id: 'keyboard', label: 'Keyboard', icon: Keyboard, section: 'KABMO', description: 'Every command shortcut, the composer Enter keys, and chord conflicts.' },
  { id: 'notifications', label: 'Notifications', icon: Bell, section: 'KABMO', description: 'Done and waiting sounds with saved uploads, separate Desktop and Mobile delivery switches, and the finished, waiting-for-you and failed run triggers.' },
  { id: 'usage', label: 'Usage', icon: BarChart3, section: 'KABMO', description: 'Build minutes quota, storage, and general usage.' },
  { id: 'token-usage', label: 'Token Usage', icon: Coins, section: 'KABMO', description: 'Token telemetry, cache, and cost breakdown.' },
  { id: 'budgets', label: 'Budgets', icon: Coins, section: 'KABMO', description: 'Spending budgets and alert thresholds per project, provider, model or harness.' },
  { id: 'analytics', label: 'Analytics', icon: BarChart3, section: 'KABMO', description: 'Cross-session run outcomes, duration, tool failures and cost.' },
  { id: 'automation', label: 'Automation', icon: KeyRound, section: 'KABMO', description: 'Scoped API tokens and signed outbound webhooks.' },
  { id: 'storage', label: 'Storage', icon: Boxes, section: 'KABMO', description: 'Disk usage, guarded retention, database compaction and backups.' },
  { id: 'prompt-history', label: 'Prompt History', icon: History, section: 'KABMO', description: 'Search, copy, and delete prompts sent in chats.' },
  { id: 'snippets', label: 'Snippets', icon: BookOpen, section: 'KABMO', description: 'Reusable prompts with variables.' },
  { id: 'approvals', label: 'Approvals', icon: Sliders, section: 'KABMO', description: 'Workspace-scoped allow, deny and ask rules for tool approvals.' },
  { id: 'panel-plugins', label: 'Plugins Kabmo', icon: Puzzle, section: 'KABMO', description: 'Plugins installed into Kabmo: panels, background services, and the MCP servers they register.' },
  // ACCOUNTS
  { id: 'accounts', label: 'Accounts', icon: Users, section: 'ACCOUNTS', description: 'Sign-in accounts, their names, passwords and workspace access.' },
  // CONNECT
  { id: 'connect', label: 'Connect', icon: Radio, section: 'CONNECT', description: 'Tunnels, addresses, and the devices paired to this server.' },
  // WORKSPACE
  { id: 'projects', label: 'Projects', icon: FolderGit, section: 'WORKSPACE', description: 'Workspace directories, roots, and ignored paths.' },
  { id: 'git', label: 'Git', icon: GitBranch, section: 'WORKSPACE', description: 'Commit message generation, the agent that writes it, and the prompt template.' },
  // OMP
  { id: 'omp', label: 'OMP Engine', icon: Cpu, section: 'OMP', description: 'Live agent state and native omp config keys.' },
  { id: 'providers', label: 'Providers', icon: Cloud, section: 'OMP', description: 'AI model engines, endpoints, and credentials.' },
  { id: 'agents', label: 'Agents', icon: Bot, section: 'OMP', description: 'Autonomous agent persona, self-healing, and reasoning.' },
  { id: 'behavior', label: 'Behavior', icon: Sliders, section: 'OMP', description: 'Native AGENTS.md and RULES.md: global instructions, permission gates, and safety filters.' },
  { id: 'commands', label: 'Commands', icon: Terminal, section: 'OMP', description: 'Slash command macros and terminal shortcuts.' },
  { id: 'mcp', label: 'MCP', icon: Boxes, section: 'OMP', description: 'Model Context Protocol servers and dynamic tools.' },
  { id: 'plugins', label: 'Plugins', icon: Plug, section: 'OMP', description: 'Installed omp plugins, marketplaces, features, and plugin settings.' },
  { id: 'skills', label: 'Skills', icon: Library, section: 'OMP', description: 'Manage downloaded skills and scripts.' },
  { id: 'skills-catalog', label: 'Skills Catalog', icon: BookOpen, section: 'OMP', description: 'Browse and install new skills.' },
  { id: 'secrets', label: 'Secrets', icon: KeyRound, section: 'OMP', description: 'Encrypted named values the agent reads from its secret store.' },
  // HARNESSES
  // HARNESSES — one page per agent, derived from the catalog. `harnessMenuEntries`
  // returns the overview first, then each non-built-in harness in catalog order.
  ...harnessMenuEntries().map((entry) => ({
    id: entry.id,
    label: entry.label,
    // The overview keeps a lucide glyph: it is not an agent, so a brand mark
    // would claim it were one.
    icon: Waypoints,
    section: 'HARNESSES' as const,
    ...(entry.harness ? { harness: entry.harness } : {}),
    description: entry.description,
  })),
];

const CATEGORY_MESSAGE_KEYS: Partial<Record<SettingsCategoryId, { label: MessageKey; description: MessageKey }>> = {
  appearance: { label: 'settings.category.appearance', description: 'settings.category.appearance.desc' },
  chats: { label: 'settings.category.chats', description: 'settings.category.chats.desc' },
  voice: { label: 'settings.category.voice', description: 'settings.category.voice.desc' },
  keyboard: { label: 'settings.category.keyboard', description: 'settings.category.keyboard.desc' },
  notifications: { label: 'settings.category.notifications', description: 'settings.category.notifications.desc' },
  usage: { label: 'settings.category.usage', description: 'settings.category.usage.desc' },
  'token-usage': { label: 'settings.category.tokenUsage', description: 'settings.category.tokenUsage.desc' },
  budgets: { label: 'settings.category.budgets', description: 'settings.category.budgets.desc' },
  analytics: { label: 'settings.category.analytics', description: 'settings.category.analytics.desc' },
  automation: { label: 'settings.category.automation', description: 'settings.category.automation.desc' },
  storage: { label: 'settings.category.storage', description: 'settings.category.storage.desc' },
  snippets: { label: 'settings.category.snippets', description: 'settings.category.snippets.desc' },
  'prompt-history': { label: 'settings.category.promptHistory', description: 'settings.category.promptHistory.desc' },
  approvals: { label: 'settings.category.approvals', description: 'settings.category.approvals.desc' },
  'panel-plugins': { label: 'settings.category.panelPlugins', description: 'settings.category.panelPlugins.desc' },
  accounts: { label: 'settings.category.accounts', description: 'settings.category.accounts.desc' },
  connect: { label: 'settings.category.connect', description: 'settings.category.connect.desc' },
  projects: { label: 'settings.category.projects', description: 'settings.category.projects.desc' },
  git: { label: 'settings.category.git', description: 'settings.category.git.desc' },
  omp: { label: 'settings.category.omp', description: 'settings.category.omp.desc' },
  providers: { label: 'settings.category.providers', description: 'settings.category.providers.desc' },
  agents: { label: 'settings.category.agents', description: 'settings.category.agents.desc' },
  behavior: { label: 'settings.category.behavior', description: 'settings.category.behavior.desc' },
  commands: { label: 'settings.category.commands', description: 'settings.category.commands.desc' },
  mcp: { label: 'settings.category.mcp', description: 'settings.category.mcp.desc' },
  plugins: { label: 'settings.category.plugins', description: 'settings.category.plugins.desc' },
  skills: { label: 'settings.category.skills', description: 'settings.category.skills.desc' },
  'skills-catalog': { label: 'settings.category.skillsCatalog', description: 'settings.category.skillsCatalog.desc' },
  secrets: { label: 'settings.category.secrets', description: 'settings.category.secrets.desc' },
};

const SECTION_MESSAGE_KEYS: Record<SettingsSection, MessageKey> = {
  KABMO: 'settings.section.kabmo',
  ACCOUNTS: 'settings.section.accounts',
  CONNECT: 'settings.section.connect',
  WORKSPACE: 'settings.section.workspace',
  OMP: 'settings.section.omp',
  HARNESSES: 'settings.section.harnesses',
};

/** Translate one category row, leaving dynamic harness categories as they are. */
export function localizeSettingsCategory(category: CategoryDef, t: Translator): CategoryDef {
  const keys = CATEGORY_MESSAGE_KEYS[category.id];
  if (!keys) return category;
  return { ...category, label: t(keys.label), description: t(keys.description) };
}

/**
 * The category list for a roster.
 *
 * `SETTINGS_CATEGORIES` is the build's own list; a user-added harness is not in
 * it, so the HARNESSES section is rebuilt from the ids the catalog answered.
 * The rest of the list keeps its order; the harness block is appended because
 * HARNESSES is the last group.
 */
export function settingsCategoriesFor(harnessIds?: readonly string[]): CategoryDef[] {
  // Before the catalog answers, the build's own list is the honest one: an
  // empty roster would hide every built-in harness page until the fetch lands.
  const harnessEntries = harnessMenuEntries(harnessIds && harnessIds.length > 0 ? harnessIds : undefined).map((entry) => ({
    id: entry.id,
    label: entry.label,
    icon: Waypoints,
    section: 'HARNESSES' as const,
    ...(entry.harness ? { harness: entry.harness } : {}),
    description: entry.description,
  }));
  const rest = SETTINGS_CATEGORIES.filter((category) => category.section !== 'HARNESSES');
  return [...rest, ...harnessEntries];
}

interface SettingsSidebarProps {
  activeCategory: SettingsCategoryId;
  onSelectCategory: (id: SettingsCategoryId) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onReloadOmp: () => void;
  isReloading: boolean;
  onRestartKabmo: () => void;
  isRestarting: boolean;
  /** Harness ids the user switched OFF: their rows leave the drawer. */
  disabledHarnesses?: string[];
  /** The roster's categories, when the caller has a live harness list. */
  categories?: CategoryDef[];
  className?: string;
}

export function SettingsSidebar({
  activeCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onReloadOmp,
  isReloading,
  onRestartKabmo,
  isRestarting,
  disabledHarnesses = [],
  categories = SETTINGS_CATEGORIES,
  className = ''
}: SettingsSidebarProps) {
  // A switched-off agent has no row here. The catalog list above stays complete
  // on purpose — it is what the build KNOWS, and the All Harnesses page draws
  // every entry in it with the switch that decides this. The ids arrive as a
  // PROP rather than from `useHarnesses()` so the drawer stays presentational:
  // it is drawn in table tests that must not fire a catalog read.
  const t = useT();
  const filteredCategories = categories.map((cat) => localizeSettingsCategory(cat, t)).filter(cat => {
    if (cat.harness && disabledHarnesses.includes(cat.harness)) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return cat.label.toLowerCase().includes(q) ||
      cat.section.toLowerCase().includes(q) ||
      cat.description.toLowerCase().includes(q);
  });


  return (
    <div data-mobile-settings-sidebar="" className={`flex flex-col h-full bg-canvas border-r border-ink/10 text-ink select-none ${className}`}>
      {/* Search Bar, in the sheet's one band height so the rule under it meets
          the detail header's across the modal. */}
      <div className={`${SETTINGS_BAND} px-3`} style={{ height: SETTINGS_BAND_HEIGHT }}>
        <div className="relative flex w-full items-center">
          <Search size={14} className="absolute left-2.5 text-ink/40 pointer-events-none" />
          <input
            type="text"
            placeholder={t('settings.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.currentTarget.value)}
            className="w-full bg-paper border border-ink/15 rounded-lg pl-8 pr-7 py-1.5 text-xs text-ink placeholder-ink/40 focus:outline-none focus:border-ink/40 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 text-ink/40 hover:text-ink p-0.5"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Category Navigation Items */}
      <div className="flex-1 scrollbar-overlay-container p-2 space-y-4">
        {filteredCategories.length === 0 ? (
          <div className="text-center py-8 text-xs text-ink/50 italic">
            {t('settings.noMatches')}
          </div>
        ) : (
          SETTINGS_SECTIONS.map(section => {
            const items = filteredCategories.filter(c => c.section === section);
            if (items.length === 0) return null;

            return (
              <div key={section} className="space-y-1">
                <div className="px-2.5 py-1 text-[10px] font-bold text-ink/40 tracking-wider font-mono uppercase">
                  {t(SECTION_MESSAGE_KEYS[section])}
                </div>
                <div className="space-y-0.5">
                  {items.map(item => {
                    const Icon = item.icon;
                    const isActive = activeCategory === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectCategory(item.id)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all text-left ${
                          isActive
                            ? 'bg-ink/10 font-semibold text-ink shadow-2xs'
                            : 'text-ink/75 hover:bg-ink/5 hover:text-ink'
                        }`}
                      >
                        <div className="flex items-center space-x-2.5 truncate">
                          {/* The agent's own mark, at the size the lucide glyphs
                              draw, so a mixed list keeps one rhythm. The slot is
                              fixed width because the marks' viewBoxes differ
                              (omp is 64x64, the rest 24x24) and a bare inline
                              svg would shift every label beside it. */}
                          {item.harness ? (
                            <span className="flex w-[14px] shrink-0 items-center justify-center">
                              <HarnessGlyph harness={item.harness} size={14} />
                            </span>
                          ) : (
                            <Icon size={14} className={isActive ? 'text-ink' : 'text-ink/60'} />
                          )}
                          <span className="truncate">{item.label}</span>
                        </div>
                        {item.badge && (
                          <span className="px-1.5 py-0.2 text-[10px] font-mono font-medium rounded border border-warning/30 bg-warning/15 text-warning-text">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Actions: Reload OMP + Restart Kabmo */}
      <div data-mobile-settings-footer="" className="p-2 border-t border-ink/10 flex-shrink-0 bg-canvas flex items-center gap-0.5">
        <button
          type="button"
          onClick={onReloadOmp}
          disabled={isReloading || isRestarting}
          title={t('settings.reloadOmpTitle')}
          aria-label={t('settings.reloadOmpAria')}
          className="shrink-0 flex items-center space-x-1 px-1 py-1.5 text-[11px] text-ink/75 hover:text-ink hover:bg-ink/5 rounded-lg transition-colors font-medium cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <RefreshCw size={12} className={`shrink-0 ${isReloading ? 'animate-spin text-warning-text' : 'text-ink/60'}`} />
          <span className="whitespace-nowrap">{isReloading ? t('settings.reloading') : t('settings.reloadOmp')}</span>
        </button>
        <button
          type="button"
          onClick={onRestartKabmo}
          disabled={isReloading || isRestarting}
          title={t('settings.restartKabmoTitle')}
          aria-label={t('settings.restartKabmoAria')}
          className="flex-1 min-w-0 flex items-center space-x-1 px-1 py-1.5 text-[11px] text-ink/75 hover:text-ink hover:bg-ink/5 rounded-lg transition-colors font-medium cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <Power size={12} className={`shrink-0 ${isRestarting ? 'animate-pulse text-warning-text' : 'text-ink/60'}`} />
          <span className="truncate">{isRestarting ? t('settings.restarting') : t('settings.restartKabmo')}</span>
        </button>
      </div>
    </div>
  );
}
