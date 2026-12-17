/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import { CHECKBOX_CLASS } from '@/client/components/common/checkbox/style';

interface TokenRecord {
  id: string;
  name: string;
  scopes: string[];
  workspaceScope: string;
  createdAt: number;
  lastUsedAt: number | null;
  expiresAt: number | null;
  revokedAt: number | null;
}

interface WebhookRecord {
  id: string;
  url: string;
  events: string[];
  enabled: boolean;
  createdAt: number;
}

const SCOPES = ['sessions:read', 'changes:read', 'usage:read', 'schedules:read', 'schedules:write', 'events:read'];
const EVENTS = ['run.finish', 'run.error', 'ask', 'schedule.complete', 'budget.threshold', 'notification'];

const inputClass = 'rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-xs text-ink';

/** Settings → Automation: scoped API tokens and signed outbound webhooks. */
export function AutomationSettings() {
  const [tokens, setTokens] = useState<TokenRecord[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tokenName, setTokenName] = useState('');
  const [workspaceScope, setWorkspaceScope] = useState('');
  const [scopes, setScopes] = useState<string[]>(['sessions:read']);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [hookUrl, setHookUrl] = useState('');
  const [hookEvents, setHookEvents] = useState<string[]>(['run.finish', 'run.error']);
  const [hookSecret, setHookSecret] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [tokenRes, hookRes] = await Promise.all([
        fetch('/api/automation/tokens'),
        fetch('/api/automation/webhooks'),
      ]);
      const tokenBody = await tokenRes.json().catch(() => ({}));
      const hookBody = await hookRes.json().catch(() => ({}));
      if (!tokenRes.ok) throw new Error(typeof tokenBody.error === 'string' ? tokenBody.error : 'Failed to load tokens.');
      if (!hookRes.ok) throw new Error(typeof hookBody.error === 'string' ? hookBody.error : 'Failed to load webhooks.');
      setTokens(tokenBody.tokens ?? []);
      setWebhooks(hookBody.webhooks ?? []);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = (list: string[], value: string, update: (next: string[]) => void) => {
    update(list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value]);
  };

  const createToken = useCallback(async () => {
    try {
      const response = await fetch('/api/automation/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: tokenName, scopes, workspaceScope }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Failed to create token.');
      setRevealed(body.token);
      setTokens(body.tokens ?? []);
      setTokenName('');
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [scopes, tokenName, workspaceScope]);

  const revoke = useCallback(async (id: string) => {
    const response = await fetch(`/api/automation/tokens/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(typeof body.error === 'string' ? body.error : 'Failed to revoke token.');
      return;
    }
    setTokens(body.tokens ?? []);
  }, []);

  const createHook = useCallback(async () => {
    try {
      const response = await fetch('/api/automation/webhooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: hookUrl, events: hookEvents, workspaceScope }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Failed to create webhook.');
      setHookSecret(body.secret);
      setWebhooks(body.webhooks ?? []);
      setHookUrl('');
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [hookEvents, hookUrl, workspaceScope]);

  const removeHook = useCallback(async (id: string) => {
    const response = await fetch(`/api/automation/webhooks/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(typeof body.error === 'string' ? body.error : 'Failed to delete webhook.');
      return;
    }
    setWebhooks(body.webhooks ?? []);
  }, []);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <p className="text-[11px] leading-relaxed text-ink/60">
        API tokens grant scoped read access to the HTTP API. Webhooks POST signed event JSON to your receiver. When UI auth is off, anyone who can reach this server already has access.
      </p>
      {error && <p className="rounded-lg border border-ink/10 bg-ink/[0.03] px-3 py-2 text-[11px] text-ink/70">{error}</p>}

      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">API tokens</header>
        <div className="space-y-2 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Token name" placeholder="Name" value={tokenName} onInput={(e) => setTokenName(e.currentTarget.value)} className={inputClass} />
            <input aria-label="Workspace scope" placeholder="Workspace root (optional)" value={workspaceScope} onInput={(e) => setWorkspaceScope(e.currentTarget.value)} className={`${inputClass} w-56`} />
          </div>
          <div className="flex flex-wrap gap-2">
            {SCOPES.map((scope) => (
              <label key={scope} className="flex items-center gap-1 text-[11px] text-ink/75">
                <input type="checkbox" className={CHECKBOX_CLASS} checked={scopes.includes(scope)} onChange={() => toggle(scopes, scope, setScopes)} />
                {scope}
              </label>
            ))}
          </div>
          <button
            type="button"
            disabled={!tokenName.trim() || scopes.length === 0}
            onClick={() => void createToken()}
            className="rounded-md border border-ink/20 px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-50"
          >
            Create token
          </button>
          {revealed && (
            <div className="rounded-lg border border-ink/15 bg-ink/[0.03] p-2 text-[11px] text-ink/75">
              <div>Copy this token now; it is shown once.</div>
              <code className="mt-1 block break-all font-mono text-[10px] text-ink">{revealed}</code>
            </div>
          )}
          {tokens.length > 0 && (
            <ul className="divide-y divide-ink/10 border-t border-ink/10">
              {tokens.map((token) => (
                <li key={token.id} className="flex items-start justify-between gap-2 py-2 text-[11px] text-ink/75">
                  <div>
                    <div className="font-medium text-ink">{token.name}{token.revokedAt ? ' (revoked)' : ''}</div>
                    <div className="text-[10px] text-ink/55">{token.scopes.join(', ')}{token.workspaceScope ? ` · ${token.workspaceScope}` : ''}</div>
                  </div>
                  {!token.revokedAt && (
                    <button type="button" onClick={() => void revoke(token.id)} className="text-[11px] text-ink/60">Revoke</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">Outbound webhooks</header>
        <div className="space-y-2 p-4">
          <input aria-label="Webhook URL" placeholder="https://receiver.example/hook" value={hookUrl} onInput={(e) => setHookUrl(e.currentTarget.value)} className={`${inputClass} w-full`} />
          <div className="flex flex-wrap gap-2">
            {EVENTS.map((event) => (
              <label key={event} className="flex items-center gap-1 text-[11px] text-ink/75">
                <input type="checkbox" className={CHECKBOX_CLASS} checked={hookEvents.includes(event)} onChange={() => toggle(hookEvents, event, setHookEvents)} />
                {event}
              </label>
            ))}
          </div>
          <button
            type="button"
            disabled={!hookUrl.trim() || hookEvents.length === 0}
            onClick={() => void createHook()}
            className="rounded-md border border-ink/20 px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-50"
          >
            Create webhook
          </button>
          {hookSecret && (
            <div className="rounded-lg border border-ink/15 bg-ink/[0.03] p-2 text-[11px] text-ink/75">
              Signing secret (shown once): <code className="break-all font-mono text-[10px] text-ink">{hookSecret}</code>
            </div>
          )}
          {webhooks.length > 0 && (
            <ul className="divide-y divide-ink/10 border-t border-ink/10">
              {webhooks.map((hook) => (
                <li key={hook.id} className="flex items-start justify-between gap-2 py-2 text-[11px] text-ink/75">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-ink">{hook.url}</div>
                    <div className="text-[10px] text-ink/55">{hook.events.join(', ')}</div>
                  </div>
                  <button type="button" onClick={() => void removeHook(hook.id)} className="text-[11px] text-ink/60">Delete</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
