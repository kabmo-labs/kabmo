/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The rows omp 19.5.0 and later add to the settings schema. Same contract as
 * the sibling release files: a regenerated schema cannot silently offer a key
 * the binary rejects or keep a default the binary no longer uses.
 */

import { describe, expect, test } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';
import type { SchemaEntry } from '@kabmo-labs/kabmo-omp/schema/schema-types';

describe('OMP_SCHEMA release rows (19.5.0+)', () => {
  test("19.5.0 retires foreign reasoning and offers the refusal and search rows", () => {
    // Measured against `omp config list --json` on 19.5.0: 697 keys, 526 of
    // which reach the panel (19.5.1's one config-only row moves the total to
    // 698 without adding a panel entry). The release DELETES
    // `relocateForeignReasoning` with the "Carry Foreign Reasoning to Claude"
    // feature, and adds two panel rows — both booleans off by default, so no
    // new `ui.condition` arrives.
    expect(OMP_SCHEMA.source).toContain('698 settings');
    expect(OMP_SCHEMA.entries.relocateForeignReasoning).toBeUndefined();

    const expected: Record<
      string,
      { type: SchemaEntry['type']; tab: string; group: string; default: unknown; condition?: string }
    > = {
      'providers.anthropic.dumpRefusals': {
        type: 'boolean',
        tab: 'providers',
        group: 'Privacy',
        default: false,
      },
      'providers.webSearchProviderChoice': {
        type: 'boolean',
        tab: 'providers',
        group: 'Services',
        default: false,
      },
    };
    for (const [key, want] of Object.entries(expected)) {
      const entry = OMP_SCHEMA.entries[key];
      expect({
        key,
        entry: entry && {
          type: entry.type,
          tab: entry.ui.tab,
          group: entry.ui.group,
          default: entry.default,
          ...(want.condition ? { condition: entry.ui.condition } : {}),
        },
      }).toEqual({ key, entry: want });
    }
  });

  test('19.5.0 moves three defaults: cache keepalive, idle compaction and edit mode', () => {
    // Claude subscriptions keep their prompt cache warm by default now, idle
    // compaction runs before the next prompt once the cache is cold, and a new
    // session edits with the sloppy grammar (`@@:open`/`@@:find`/`@@:rep`).
    // Kabmo's own UI reads the third one: its edit card and the changes journal
    // parse that payload shape.
    expect(OMP_SCHEMA.entries['providers.anthropic.cacheKeepalive']?.default).toBe(true);
    expect(OMP_SCHEMA.entries['compaction.idleEnabled']?.default).toBe(true);
    expect(OMP_SCHEMA.entries['edit.mode']?.default).toBe('sloppy');
    expect(OMP_SCHEMA.entries['edit.mode']?.values).toContain('sloppy');
  });

  test('19.5.1 adds a config-only memory row and moves two descriptions', () => {
    // Measured against `omp config list --json` on 19.5.1: 698 keys, still 526
    // which reach the panel. `mnemopi.denseMinCosine` carries no `ui` block,
    // so neither omp's own panel nor this schema offers it — the source total
    // moves because `omp config set` accepts it.
    expect(OMP_SCHEMA.source).toContain('698 settings');
    expect(OMP_SCHEMA.entries['mnemopi.denseMinCosine']).toBeUndefined();
    // The provider row now names the plan cap its per-credential limit cannot
    // raise, and the browser row names the headless fallback it gates.
    expect(OMP_SCHEMA.entries['providers.maxInFlightRequests']?.ui.description).toContain(
      "their auth rule's cap"
    );
    expect(OMP_SCHEMA.entries['browser.enabled']?.ui.description).toContain('headless browser');
  });
});
