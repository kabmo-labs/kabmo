/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import {
  loadAcpPlanDocuments,
  loadAcpPlanEntries,
  saveAcpPlanDocuments,
  saveAcpPlanEntries,
} from './acp-plan-state.server';

beforeEach(async () => {
  await isolateDb();
});

afterAll(async () => {
  await releaseDb();
});

describe('ACP plan snapshot', () => {
  test('a saved list is read back for a closed session', async () => {
    const entries = [
      { content: 'Read the loader', status: 'completed' },
      { content: 'Run the suite', status: 'pending' },
    ];
    await saveAcpPlanEntries('acp-plan-1', entries);
    expect(await loadAcpPlanEntries('acp-plan-1')).toEqual(entries);
  });

  test('a later snapshot replaces the previous one', async () => {
    await saveAcpPlanEntries('acp-plan-2', [{ content: 'Old', status: 'pending' }]);
    await saveAcpPlanEntries('acp-plan-2', [{ content: 'New', status: 'completed' }]);
    expect(await loadAcpPlanEntries('acp-plan-2')).toEqual([{ content: 'New', status: 'completed' }]);
  });

  test('an unknown session answers null, not an empty cleared list', async () => {
    expect(await loadAcpPlanEntries('acp-plan-missing')).toBeNull();
  });

  test('a cleared list is stored as an empty array, not a missing row', async () => {
    await saveAcpPlanEntries('acp-plan-3', []);
    expect(await loadAcpPlanEntries('acp-plan-3')).toEqual([]);
  });

  test('markdown plan documents are read back for the Plan panel', async () => {
    const documents = [{ planId: 'plan-mode', content: '# Ship it', updatedAt: 42 }];
    await saveAcpPlanDocuments('acp-plan-docs', documents);
    expect(await loadAcpPlanDocuments('acp-plan-docs')).toEqual(documents);
  });

  test('an unknown session has no documents, not an empty list', async () => {
    expect(await loadAcpPlanDocuments('acp-plan-docs-missing')).toBeNull();
  });

  test('a cleared document set is stored as an empty array', async () => {
    await saveAcpPlanDocuments('acp-plan-docs-empty', []);
    expect(await loadAcpPlanDocuments('acp-plan-docs-empty')).toEqual([]);
  });
});
