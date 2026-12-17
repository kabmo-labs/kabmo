/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useEffect, useState } from 'preact/hooks';

export interface PromptSnippetRecord {
  id: string;
  scope: 'user' | 'workspace';
  workspaceId: string;
  name: string;
  description: string;
  body: string;
}

interface Draft {
  id: string | null;
  name: string;
  description: string;
  body: string;
  scope: 'user' | 'workspace';
  workspaceId: string;
}

const EMPTY_DRAFT: Draft = { id: null, name: '', description: '', body: '', scope: 'user', workspaceId: '' };

async function requestSnippets(path = '/api/snippets', init?: RequestInit): Promise<PromptSnippetRecord[]> {
  const response = await fetch(path, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'The request failed.');
  return Array.isArray(data.snippets) ? data.snippets : [];
}

/** Settings → Snippets: create, edit, delete, and import/export reusable prompts. */
export function SnippetSettings() {
  const [snippets, setSnippets] = useState<PromptSnippetRecord[]>([]);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setSnippets(await requestSnippets());
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(async () => {
    setBusy(true);
    try {
      const payload = JSON.stringify({
        name: draft.name,
        description: draft.description,
        body: draft.body,
        scope: draft.scope,
        workspaceId: draft.workspaceId,
      });
      const next = await requestSnippets(
        draft.id ? `/api/snippets/${encodeURIComponent(draft.id)}` : '/api/snippets',
        { method: draft.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: payload },
      );
      setSnippets(next);
      setDraft(EMPTY_DRAFT);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }, [draft]);

  const remove = useCallback(async (id: string) => {
    try {
      const response = await fetch(`/api/snippets/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'The request failed.');
      setSnippets(data.snippets ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  const exportAll = useCallback(async () => {
    const response = await fetch('/api/snippets/export');
    const data = await response.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kabmo-snippets.json';
    link.click();
    URL.revokeObjectURL(url);
  }, []);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <p className="text-[11px] leading-relaxed text-ink/60">
        Reusable prompts with variables: {'{{file}}'}, {'{{selection}}'}, {'{{workspace}}'}, {'{{branch}}'}, {'{{date}}'} and {'{{input:label}}'}.
      </p>
      {error && (
        <p className="rounded-lg border border-ink/10 bg-ink/[0.03] px-3 py-2 text-[11px] text-ink/70">{error}</p>
      )}
      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">
          {draft.id ? 'Edit snippet' : 'New snippet'}
        </header>
        <div className="space-y-2 p-4">
          <input
            aria-label="Snippet name"
            placeholder="Name"
            value={draft.name}
            onInput={(event) => setDraft({ ...draft, name: event.currentTarget.value })}
            className="w-full rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-xs text-ink"
          />
          <input
            aria-label="Snippet description"
            placeholder="Description (optional)"
            value={draft.description}
            onInput={(event) => setDraft({ ...draft, description: event.currentTarget.value })}
            className="w-full rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-xs text-ink"
          />
          <textarea
            aria-label="Snippet body"
            placeholder="Prompt body"
            rows={5}
            value={draft.body}
            onInput={(event) => setDraft({ ...draft, body: event.currentTarget.value })}
            className="w-full rounded-md border border-ink/15 bg-paper px-2 py-1.5 font-mono text-[11px] text-ink"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDraft({ ...draft, scope: draft.scope === 'user' ? 'workspace' : 'user' })}
              className="rounded-md border border-ink/15 px-2 py-1 text-[11px] text-ink/75"
            >
              Scope: {draft.scope}
            </button>
            {draft.scope === 'workspace' && (
              <input
                aria-label="Workspace id"
                placeholder="Workspace folder id"
                value={draft.workspaceId}
                onInput={(event) => setDraft({ ...draft, workspaceId: event.currentTarget.value })}
                className="w-36 rounded-md border border-ink/15 bg-paper px-2 py-1 text-[11px] text-ink"
              />
            )}
            <button
              type="button"
              disabled={busy || !draft.name.trim() || !draft.body.trim()}
              onClick={() => void save()}
              className="rounded-md border border-ink/20 px-3 py-1 text-xs font-medium text-ink disabled:opacity-50"
            >
              {busy ? 'Saving…' : draft.id ? 'Save snippet' : 'Create snippet'}
            </button>
            {draft.id && (
              <button
                type="button"
                onClick={() => setDraft(EMPTY_DRAFT)}
                className="text-[11px] text-ink/60"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="flex items-center justify-between border-b border-ink/10 px-4 py-3">
          <h4 className="text-sm font-semibold text-ink">Saved snippets</h4>
          <button type="button" onClick={() => void exportAll()} className="text-[11px] text-ink/60">
            Export JSON
          </button>
        </header>
        {snippets.length === 0 ? (
          <p className="px-4 py-6 text-[11px] text-ink/60">No snippets yet.</p>
        ) : (
          <ul className="divide-y divide-ink/10">
            {snippets.map((snippet) => (
              <li key={snippet.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-ink">{snippet.name}</div>
                  <div className="text-[10px] text-ink/55">
                    {snippet.scope === 'workspace' ? `Workspace ${snippet.workspaceId}` : 'Every workspace'}
                    {snippet.description ? ` · ${snippet.description}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDraft({
                      id: snippet.id,
                      name: snippet.name,
                      description: snippet.description,
                      body: snippet.body,
                      scope: snippet.scope,
                      workspaceId: snippet.workspaceId,
                    })}
                    className="text-ink/70"
                  >
                    Edit
                  </button>
                  <button type="button" onClick={() => void remove(snippet.id)} className="text-ink/60">
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
