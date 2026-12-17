/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { HandlerBinding } from '@/server/lib/route-adapter';
import { methodNotAllowed } from '@/server/lib/route-adapter';
import { authenticatedAccount, isAuthEnabled } from '@/server/lib/auth/guard';
import {
  createSnippet,
  deleteSnippet,
  listSnippets,
  readSnippetFields,
  updateSnippet,
  type SnippetFields,
} from '@/server/lib/snippets/store.server';

function accountIdOf(request: Request): string {
  return (isAuthEnabled() ? authenticatedAccount(request)?.id : undefined) ?? 'root';
}

async function bodyOf(request: Request): Promise<Record<string, unknown> | null> {
  const parsed = await request.json().catch(() => null);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : null;
}

const list: HandlerBinding = {
  method: 'GET',
  path: '/api/snippets',
  handler: async ({ request }) => json({ snippets: await listSnippets(accountIdOf(request)) }),
};

const create: HandlerBinding = {
  method: 'POST',
  path: '/api/snippets',
  handler: async ({ request }) => {
    const body = await bodyOf(request);
    if (!body) return json({ error: 'Expected a JSON object body' }, { status: 400 });
    const fields = readSnippetFields(body);
    if (!fields.ok) return json({ error: fields.error }, { status: 400 });
    const result = await createSnippet(accountIdOf(request), fields.value as SnippetFields);
    if (!result.ok) return json({ error: result.error }, { status: 409 });
    return json({ snippet: result.snippet, snippets: await listSnippets(accountIdOf(request)) });
  },
};

const update: HandlerBinding = {
  method: 'PUT',
  path: '/api/snippets/:id',
  handler: async ({ request, params }) => {
    const id = params.id;
    if (!id) return json({ error: 'id is required' }, { status: 400 });
    const body = await bodyOf(request);
    if (!body) return json({ error: 'Expected a JSON object body' }, { status: 400 });
    const fields = readSnippetFields(body, true);
    if (!fields.ok) return json({ error: fields.error }, { status: 400 });
    const result = await updateSnippet(accountIdOf(request), id, fields.value);
    if (!result.ok) return json({ error: result.error }, { status: 409 });
    if (!result.snippet) return json({ error: 'Snippet not found' }, { status: 404 });
    return json({ snippet: result.snippet, snippets: await listSnippets(accountIdOf(request)) });
  },
};

const remove: HandlerBinding = {
  method: 'DELETE',
  path: '/api/snippets/:id',
  handler: async ({ request, params }) => {
    const id = params.id;
    if (!id) return json({ error: 'id is required' }, { status: 400 });
    const removed = await deleteSnippet(accountIdOf(request), id);
    if (!removed) return json({ error: 'Snippet not found' }, { status: 404 });
    return json({ removed: id, snippets: await listSnippets(accountIdOf(request)) });
  },
};

const exportSnippets: HandlerBinding = {
  method: 'GET',
  path: '/api/snippets/export',
  handler: async ({ request }) => {
    const snippets = await listSnippets(accountIdOf(request));
    return json({ format: 'kabmo-snippets', version: 1, snippets });
  },
};

const importSnippets: HandlerBinding = {
  method: 'POST',
  path: '/api/snippets/import',
  handler: async ({ request }) => {
    const body = await bodyOf(request);
    const raw = Array.isArray(body?.snippets) ? body.snippets : null;
    if (!raw) return json({ error: 'Expected { snippets: [...] }' }, { status: 400 });
    const policy = body?.onDuplicate === 'replace' || body?.onDuplicate === 'rename' ? body.onDuplicate : 'skip';
    const account = accountIdOf(request);
    let imported = 0;
    let skipped = 0;
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const fields = readSnippetFields(entry as Record<string, unknown>);
      if (!fields.ok) return json({ error: fields.error }, { status: 400 });
      const candidate = fields.value as SnippetFields;
      const result = await createSnippet(account, candidate);
      if (result.ok) {
        imported += 1;
        continue;
      }
      if (!result.error.includes('already exists')) return json({ error: result.error }, { status: 500 });
      if (policy === 'skip') {
        skipped += 1;
        continue;
      }
      const existing = (await listSnippets(account)).find(
        (snippet) => snippet.scope === candidate.scope && snippet.workspaceId === candidate.workspaceId && snippet.name === candidate.name,
      );
      if (!existing) {
        skipped += 1;
        continue;
      }
      if (policy === 'replace') {
        const updated = await updateSnippet(account, existing.id, candidate);
        if (!updated.ok) return json({ error: updated.error }, { status: 500 });
        imported += 1;
      } else {
        const renamed = await createSnippet(account, { ...candidate, name: `${candidate.name} (imported)` });
        if (renamed.ok) imported += 1;
        else skipped += 1;
      }
    }
    return json({ imported, skipped, snippets: await listSnippets(account) });
  },
};

export const snippetBindings: HandlerBinding[] = [
  list,
  create,
  update,
  remove,
  exportSnippets,
  importSnippets,
  { method: 'GET', path: '/api/snippets/:id', handler: methodNotAllowed },
];
