/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Row assertions for the settings-schema release specs.
 *
 * Extracted because `schema-releases.test.ts` sits at the 350-line ceiling:
 * every omp release adds rows there, and a second copy of these checks is how
 * two specs drift into asserting different shapes of the same row.
 */

import { expect } from 'bun:test';

import { OMP_SCHEMA } from '@/shared/lib/omp/config/schema';
import type { SchemaEntry } from '@kabmo-labs/kabmo-omp/schema/schema-types';

export const SKIP = Symbol('skip-default');

export interface Extra {
  condition?: string;
  ordered?: boolean;
  values?: readonly string[];
  options?: readonly string[];
  label?: string;
}

export type Row = readonly [key: string, type: SchemaEntry['type'], tab: string, group: string, def: unknown, extra?: Extra];

export function checkRows(rows: readonly Row[]): void {
  for (const [key, type, tab, group, def, extra = {}] of rows) {
    const entry = OMP_SCHEMA.entries[key];
    expect(entry, key).toBeDefined();
    expect(entry?.type, key).toBe(type);
    expect(entry?.ui.tab, key).toBe(tab);
    expect(entry?.ui.group, key).toBe(group);
    if (def !== SKIP) expect(entry?.default, key).toEqual(def);
    if ('condition' in extra) expect(entry?.ui.condition, key).toBe(extra.condition);
    if ('ordered' in extra) expect(entry?.ui.ordered, key).toBe(extra.ordered);
    if (extra.label !== undefined) expect(entry?.ui.label, key).toBe(extra.label);
    if (extra.values) expect(entry?.values, key).toEqual([...extra.values]);
    if (extra.options) {
      const options = entry?.ui.options;
      expect(Array.isArray(options) ? options.map((option) => option.value) : options, key).toEqual([...extra.options]);
    }
  }
}

export function absent(keys: readonly string[]): void {
  for (const key of keys) expect(OMP_SCHEMA.entries[key], key).toBeUndefined();
}
