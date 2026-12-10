/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Settings → Secrets: named values the agent reads as `@s:name`.
 *
 * Values are write-only here: the CLI store lists names and timestamps, never
 * plaintext, and this page does not invent a reveal. The add field is a
 * password input; the value travels to the server in the POST body and to the
 * CLI on stdin, never in argv.
 */

import { useEffect, useState } from 'preact/hooks';
import { AlertCircle, KeyRound, Loader2, Pencil, Plus, Trash2 } from 'lucide-preact';
import { Modal } from '@/client/components/common/Modal';

interface SecretRow {
  name: string;
  updatedAt: string | null;
}

interface SecretsPayload {
  storage?: string;
  secrets?: SecretRow[];
  error?: string;
}

async function readSecrets(): Promise<SecretsPayload> {
  const res = await fetch('/api/settings/secrets');
  const body = (await res.json().catch(() => ({}))) as SecretsPayload;
  if (!res.ok) throw new Error(body.error ?? `Could not read secrets (HTTP ${res.status})`);
  return body;
}

async function writeSecret(body: Record<string, unknown>): Promise<void> {
  const res = await fetch('/api/settings/secrets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.ok) return;
  const answer = (await res.json().catch(() => ({}))) as { error?: string };
  throw new Error(answer.error ?? `Secret operation failed (HTTP ${res.status})`);
}

export function SecretsSettings() {
  const [rows, setRows] = useState<SecretRow[]>([]);
  const [storage, setStorage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<{ name: string; draft: string } | null>(null);
  const [removing, setRemoving] = useState<SecretRow | null>(null);

  const reload = () => {
    setLoading(true);
    setError(null);
    readSecrets()
      .then((body) => {
        setRows(body.secrets ?? []);
        setStorage(body.storage ?? '');
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not read secrets'))
      .finally(() => setLoading(false));
  };

  useEffect(reload, []);

  const add = async () => {
    if (busy || !name.trim() || !value) return;
    setBusy(true);
    setError(null);
    try {
      await writeSecret({ action: 'add', name: name.trim(), value });
      setName('');
      setValue('');
      reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the secret');
    } finally {
      setBusy(false);
    }
  };

  const rename = async () => {
    if (busy || !renaming?.draft.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await writeSecret({ action: 'rename', name: renaming.name, newName: renaming.draft.trim() });
      setRenaming(null);
      reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not rename the secret');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (busy || !removing) return;
    setBusy(true);
    setError(null);
    try {
      await writeSecret({ action: 'remove', name: removing.name });
      setRemoving(null);
      reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove the secret');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto scrollbar-overlay-container p-4 md:p-6">
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <header className="space-y-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <KeyRound size={15} /> Secrets
          </h2>
          <p className="text-[11.5px] leading-relaxed text-ink/60">
            Named values the agent reads as <code className="font-mono">@s:name</code>. Only the names are stored
            here; the values are encrypted by omp and never shown again.
          </p>
          {storage && <p className="text-[10.5px] font-mono text-ink/45">storage: {storage}</p>}
        </header>

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded border border-error/30 bg-error/10 px-3 py-2 text-[11.5px] text-error-text">
            <AlertCircle size={14} className="mt-0.5 shrink-0" /> {error}
          </p>
        )}

        <form
          className="space-y-2 rounded-lg border border-ink/10 bg-canvas/50 p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[140px] flex-1 text-[11px] text-ink/60">
              Name
              <input
                value={name}
                onInput={(event) => setName(event.currentTarget.value)}
                placeholder="deploy-token"
                autoComplete="off"
                className="mt-1 w-full rounded border border-ink/15 bg-paper px-2 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-ink/35"
              />
            </label>
            <label className="min-w-[160px] flex-1 text-[11px] text-ink/60">
              Value
              <input
                type="password"
                value={value}
                onInput={(event) => setValue(event.currentTarget.value)}
                placeholder="stored encrypted"
                autoComplete="new-password"
                className="mt-1 w-full rounded border border-ink/15 bg-paper px-2 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-ink/35"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !name.trim() || !value}
              className="flex items-center gap-1.5 rounded border border-ink/25 bg-ink/10 px-3 py-1.5 text-[11.5px] text-ink hover:bg-ink/15 disabled:opacity-50"
            >
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Save
            </button>
          </div>
          <p className="text-[10.5px] text-ink/45">
            Letters, digits, dots, dashes and underscores. The value is sent on stdin, never in a command line.
          </p>
        </form>

        <section className="rounded-lg border border-ink/10">
          <h3 className="border-b border-ink/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink/55">
            Stored secrets
          </h3>
          {loading && rows.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-[11.5px] text-ink/50">
              <Loader2 size={14} className="animate-spin" /> Reading secrets…
            </div>
          ) : rows.length === 0 ? (
            <p className="px-3 py-6 text-center text-[11.5px] text-ink/45">No secrets stored.</p>
          ) : (
            <ul className="divide-y divide-ink/5">
              {rows.map((row) => (
                <li key={row.name} className="flex items-center gap-2 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink">@s:{row.name}</span>
                  {row.updatedAt && (
                    <span className="hidden shrink-0 text-[10.5px] font-mono text-ink/40 sm:block">
                      {new Date(row.updatedAt).toLocaleString()}
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Rename ${row.name}`}
                    title="Rename"
                    onClick={() => setRenaming({ name: row.name, draft: row.name })}
                    className="rounded p-1 text-ink/45 hover:bg-ink/5 hover:text-ink"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${row.name}`}
                    title="Remove"
                    onClick={() => setRemoving(row)}
                    className="rounded p-1 text-ink/45 hover:bg-error/10 hover:text-error-text"
                  >
                    <Trash2 size={12} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {renaming && (
        <Modal
          onClose={() => (busy ? undefined : setRenaming(null))}
          header={<span className="text-[13px] font-semibold text-ink">Rename secret</span>}
          ariaLabel="Rename secret"
        >
          <p className="mb-2 font-mono text-[11.5px] text-ink/60">@s:{renaming.name}</p>
          <input
            value={renaming.draft}
            autoFocus
            onInput={(event) => setRenaming({ ...renaming, draft: event.currentTarget.value })}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              void rename();
            }}
            aria-label="New secret name"
            className="w-full rounded border border-ink/20 bg-canvas px-2 py-1.5 font-mono text-[12px] text-ink outline-none focus:border-ink/40"
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setRenaming(null)}
              className="rounded border border-ink/20 px-3 py-1.5 text-[11.5px] text-ink/70 hover:bg-ink/5 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !renaming.draft.trim()}
              onClick={() => void rename()}
              className="rounded border border-ink/25 bg-ink/10 px-3 py-1.5 text-[11.5px] text-ink hover:bg-ink/15 disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Rename'}
            </button>
          </div>
        </Modal>
      )}

      {removing && (
        <Modal
          onClose={() => (busy ? undefined : setRemoving(null))}
          header={<span className="text-[13px] font-semibold text-ink">Remove secret?</span>}
          ariaLabel="Remove secret"
        >
          <p className="text-[11.5px] leading-relaxed text-ink/65">
            <span className="font-mono">@s:{removing.name}</span> will be deleted. An agent still reading it will
            fail on the next turn.
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setRemoving(null)}
              className="rounded border border-ink/20 px-3 py-1.5 text-[11.5px] text-ink/70 hover:bg-ink/5 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void remove()}
              className="rounded border border-error/40 bg-error/10 px-3 py-1.5 text-[11.5px] text-error-text hover:bg-error/15 disabled:opacity-50"
            >
              {busy ? 'Removing…' : 'Remove'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}