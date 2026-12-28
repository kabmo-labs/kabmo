/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Runtime schema access for the OMP Engine settings panel. The static
 * schema JSON (extracted from oh-my-pi's settings-schema.ts) drives tab,
 * group, label, and editor shape; live values come from the omp config CLI
 * bridge. Condition names mirror upstream's `CONDITIONS` map in
 * packages/coding-agent/src/modes/components/settings-defs.ts — entries with
 * a `ui.condition` render only when the condition holds.
 */

import schemaJson from '@/client/data/settings/omp-schema.json';
import type { OmpSchema, SchemaEntry } from '@kabmo-labs/kabmo-omp/schema/schema-types';
import type { ConfigEntry } from '@kabmo-labs/kabmo-omp/config-files/config-cli';
import { SCHEMA_EXTRAS } from '@kabmo-labs/kabmo-omp/schema/schema-extras';

export const OMP_SCHEMA = schemaJson as unknown as OmpSchema;

/** All UI entries: upstream schema plus Kabmo-documented extras. */
export const ALL_SCHEMA_ENTRIES: Record<string, SchemaEntry> = {
  ...OMP_SCHEMA.entries,
  ...SCHEMA_EXTRAS,
};

/** Live value for a key from the config snapshot; undefined when unset. */
export function configValue(entries: Record<string, ConfigEntry>, key: string): unknown {
  return entries[key]?.value;
}

/** Live value, or the generated schema's default when config.yml holds none. */
function effectiveValue(entries: Record<string, ConfigEntry>, key: string): unknown {
  return entries[key]?.value ?? OMP_SCHEMA.entries[key]?.default;
}

/**
 * Evaluate a `ui.condition` against the live config snapshot. Conditions
 * that describe the host terminal (macOS, image protocol) always hold in
 * Kabmo web view, which has neither platform limitation.
 */
export function isConditionMet(condition: string | undefined, entries: Record<string, ConfigEntry>): boolean {
  switch (condition) {
    case undefined:
      return true;
    case 'advisorEnabled':
      return configValue(entries, 'advisor.enabled') === true;
    case 'vimModeEnabled':
      return configValue(entries, 'tui.vimMode') === true;
    case 'hindsightActive':
      return configValue(entries, 'memory.backend') === 'hindsight';
    case 'mnemopiActive':
      return configValue(entries, 'memory.backend') === 'mnemopi';
    case 'autolearnActive':
      return configValue(entries, 'autolearn.enabled') === true;
    case 'autoThinkingActive':
      return configValue(entries, 'defaultThinkingLevel') === 'auto';
    case 'usageAwareFallbackEnabled':
      return configValue(entries, 'retry.usageAwareFallback') === true;
    case 'planModeEnabled':
      return configValue(entries, 'plan.enabled') === true;
    // omp 18.16.0's `composer.predictionAlternatives` hangs off this one: the
    // alternatives row is a modifier of composer predictions, and offering it
    // while predictions are off would present a setting the user cannot reach
    // a use for. Upstream evaluates `cfgComposerPredictions.get(s) === true`.
    case 'composerPredictionsEnabled':
      return configValue(entries, 'composer.predictions') === true;
    // omp 19.6.0 replaced the two boolean usage switches with
    // `display.usage.enabled` + `display.usage.items`. Upstream gates every
    // usage row on the first (default ON) and `display.stepSummaries` on a
    // request-scoped item actually being drawn.
    case 'usageLinesShown':
      return effectiveValue(entries, 'display.usage.enabled') === true;
    case 'requestUsageShown': {
      if (effectiveValue(entries, 'display.usage.enabled') !== true) return false;
      const items = effectiveValue(entries, 'display.usage.items');
      return Array.isArray(items)
        && items.some((item) => typeof item === 'string' && item.startsWith('request.'));
    }
    case 'planAutosaveEnabled':
      return configValue(entries, 'plan.enabled') === true && configValue(entries, 'plan.autosave') === true;
    case 'unexpectedStopSmart':
      return configValue(entries, 'features.unexpectedStopDetection') === 'smart';
    // omp 19.8.3 gates compaction's Spotlight method and its tuning rows on
    // the Spotlight experiment (`spotlight.experiment.enabled`, default OFF).
    // Upstream hides both the rows and the option; falling through to the
    // default arm would offer a mode the session will not run.
    case 'spotlightEnabled':
      return configValue(entries, 'spotlight.experiment.enabled') === true;
    case 'macOS':
    case 'hasImageProtocol':
      return true;
    // omp 19.4.3's `lsp.*` hardening rows are hidden upstream when the settings
    // view is scoped to a PROJECT, because project settings cannot set them.
    // Kabmo writes through `omp config set` with no scope flag (the user file),
    // so the row is always settable here and must never disappear.
    case 'lspProjectConfigNotProject':
    case 'lspLocalBinariesNotProject':
    case 'lspWorkspaceDiagnosticsNotProject':
      return true;
    // omp 19.8.12 hides `tools.textToolCalls` when a PROJECT layer supplies it
    // (project settings may not enable in-band text tool calls). Same reason as
    // the lsp rows: Kabmo edits the user layer, so the row stays visible.
    case 'textToolCallsNotProject':
      return true;
    default:
      return true;
  }
}

/** Entries for one tab, in schema declaration order (extras last). */
export function entriesForTab(tabId: string): Array<[string, SchemaEntry]> {
  return Object.entries(ALL_SCHEMA_ENTRIES).filter(([, entry]) => entry.ui.tab === tabId);
}

/** Choices an editor may offer, dropping options gated behind a `ui.condition`. */
export function optionsForEntry(
  entry: SchemaEntry,
  entries: Record<string, ConfigEntry>,
): SchemaEntry['ui']['options'] {
  const options = entry.ui.options;
  if (!Array.isArray(options)) return options;
  return options.filter((option) => isConditionMet(option.condition, entries));
}

/** True when the row matches the search query (key, label, or description). */
export function matchesSearch(key: string, entry: SchemaEntry, query: string): boolean {
  if (!query) return true;
  return key.toLowerCase().includes(query)
    || entry.ui.label.toLowerCase().includes(query)
    || entry.ui.description.toLowerCase().includes(query);
}
