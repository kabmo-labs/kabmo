/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { randomUUID } from 'node:crypto';
import { getDb } from '@/server/db.server';

export const MAX_SNIPPET_NAME = 120;
export const MAX_SNIPPET_DESCRIPTION = 500;
export const MAX_SNIPPET_BODY = 64 * 1024;

export type SnippetScope = 'user' | 'workspace';

export interface PromptSnippet {
  id: string;
  scope: SnippetScope;
  workspaceId: string;
  name: string;
  description: string;
  body: string;
  createdAt: number;
  updatedAt: number;
}

interface SnippetRow {
  id: string;
  scope: string;
  workspace_id: string;
  name: string;
  description: string;
  body: string;
  created_at: number;
  updated_at: number;
}

function toSnippet(row: SnippetRow): PromptSnippet {
  return {
    id: row.id,
    scope: row.scope === 'workspace' ? 'workspace' : 'user',
    workspaceId: row.workspace_id,
    name: row.name,
    description: row.description,
    body: row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface SnippetInput {
  name?: unknown;
  description?: unknown;
  body?: unknown;
  scope?: unknown;
  workspaceId?: unknown;
}

export interface SnippetFields {
  name: string;
  description: string;
  body: string;
  scope: SnippetScope;
  workspaceId: string;
}

/** Validate one create/update payload; returns a sentence naming the bad field. */
export function readSnippetFields(input: SnippetInput, partial = false): { ok: true; value: Partial<SnippetFields> } | { ok: false; error: string } {
  const out: Partial<SnippetFields> = {};
  if (input.name !== undefined || !partial) {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) return { ok: false, error: 'name is required' };
    if (name.length > MAX_SNIPPET_NAME) return { ok: false, error: `name is limited to ${MAX_SNIPPET_NAME} characters` };
    out.name = name;
  }
  if (input.body !== undefined || !partial) {
    const body = typeof input.body === 'string' ? input.body : '';
    if (!body.trim()) return { ok: false, error: 'body is required' };
    if (body.length > MAX_SNIPPET_BODY) return { ok: false, error: `body is limited to ${MAX_SNIPPET_BODY} characters` };
    out.body = body;
  }
  if (input.description !== undefined || !partial) {
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    if (description.length > MAX_SNIPPET_DESCRIPTION) {
      return { ok: false, error: `description is limited to ${MAX_SNIPPET_DESCRIPTION} characters` };
    }
    out.description = description;
  }
  if (input.scope !== undefined || !partial) {
    out.scope = input.scope === 'workspace' ? 'workspace' : 'user';
  }
  if (input.workspaceId !== undefined || !partial) {
    out.workspaceId = typeof input.workspaceId === 'string' || typeof input.workspaceId === 'number'
      ? String(input.workspaceId)
      : '';
  }
  if (out.scope === 'workspace' && out.workspaceId === '') {
    return { ok: false, error: 'workspaceId is required for a workspace snippet' };
  }
  if (out.scope === 'user') out.workspaceId = '';
  return { ok: true, value: out };
}

export async function listSnippets(accountId: string): Promise<PromptSnippet[]> {
  const db = await getDb();
  const rows = (await db.all(
    'SELECT id, scope, workspace_id, name, description, body, created_at, updated_at FROM prompt_snippets WHERE account_id = ? ORDER BY scope, name COLLATE NOCASE',
    [accountId],
  )) as SnippetRow[];
  return rows.map(toSnippet);
}

export async function createSnippet(
  accountId: string,
  fields: SnippetFields,
): Promise<{ ok: true; snippet: PromptSnippet } | { ok: false; error: string }> {
  const db = await getDb();
  const id = randomUUID();
  const now = Date.now();
  try {
    await db.run(
      `INSERT INTO prompt_snippets (id, account_id, scope, workspace_id, name, description, body, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, accountId, fields.scope, fields.workspaceId, fields.name, fields.description, fields.body, now, now],
    );
  } catch (error) {
    if (String(error).toLowerCase().includes('unique')) {
      return { ok: false, error: `A snippet named "${fields.name}" already exists in this scope.` };
    }
    throw error;
  }
  const row = await db.get<SnippetRow>(
    'SELECT id, scope, workspace_id, name, description, body, created_at, updated_at FROM prompt_snippets WHERE id = ?',
    [id],
  );
  return { ok: true, snippet: toSnippet(row as SnippetRow) };
}

export async function updateSnippet(
  accountId: string,
  id: string,
  patch: Partial<SnippetFields>,
): Promise<{ ok: true; snippet: PromptSnippet | null } | { ok: false; error: string }> {
  const db = await getDb();
  const existing = await db.get<SnippetRow>(
    'SELECT id, scope, workspace_id, name, description, body, created_at, updated_at FROM prompt_snippets WHERE id = ? AND account_id = ?',
    [id, accountId],
  );
  if (!existing) return { ok: true, snippet: null };
  const current = toSnippet(existing);
  const next = {
    name: patch.name ?? current.name,
    description: patch.description ?? current.description,
    body: patch.body ?? current.body,
    scope: patch.scope ?? current.scope,
    workspaceId: patch.scope === 'user' ? '' : (patch.workspaceId ?? current.workspaceId),
  };
  if (next.scope === 'workspace' && !next.workspaceId) {
    return { ok: false, error: 'workspaceId is required for a workspace snippet' };
  }
  try {
    await db.run(
      `UPDATE prompt_snippets SET scope = ?, workspace_id = ?, name = ?, description = ?, body = ?, updated_at = ?
        WHERE id = ? AND account_id = ?`,
      [next.scope, next.workspaceId, next.name, next.description, next.body, Date.now(), id, accountId],
    );
  } catch (error) {
    if (String(error).toLowerCase().includes('unique')) {
      return { ok: false, error: `A snippet named "${next.name}" already exists in this scope.` };
    }
    throw error;
  }
  return { ok: true, snippet: (await listSnippets(accountId)).find((entry) => entry.id === id) ?? null };
}

export async function deleteSnippet(accountId: string, id: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.run('DELETE FROM prompt_snippets WHERE id = ? AND account_id = ?', [id, accountId]);
  return (result.changes ?? 0) > 0;
}
