/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useEffect, useState } from 'preact/hooks';

interface ApprovalPolicy {
  id: string;
  workspaceRoot: string;
  repo: string;
  tool: string;
  decision: 'allow' | 'deny' | 'ask';
  matchKind: 'command' | 'path' | 'any';
  pattern: string;
  harness: string | null;
}

const inputClass = 'rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-xs text-ink';

/** Settings → Approvals: workspace-scoped allow/deny/ask rules with a matcher test. */
export function ApprovalPolicySettings() {
  const [policies, setPolicies] = useState<ApprovalPolicy[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [workspaceRoot, setWorkspaceRoot] = useState('');
  const [tool, setTool] = useState('bash');
  const [decision, setDecision] = useState<'allow' | 'deny' | 'ask'>('allow');
  const [matchKind, setMatchKind] = useState<'command' | 'path' | 'any'>('command');
  const [pattern, setPattern] = useState('');
  const [testSubject, setTestSubject] = useState('');
  const [testResult, setTestResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/approvals/policies');
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Failed to load policies.');
      setPolicies(body.policies ?? []);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = useCallback(async () => {
    try {
      const response = await fetch('/api/approvals/policies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceRoot, tool, decision, matchKind, pattern }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Failed to create the policy.');
      setPolicies(body.policies ?? []);
      setPattern('');
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [decision, matchKind, pattern, tool, workspaceRoot]);

  const remove = useCallback(async (id: string) => {
    const response = await fetch(`/api/approvals/policies/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(typeof body.error === 'string' ? body.error : 'Failed to delete the policy.');
      return;
    }
    setPolicies(body.policies ?? []);
  }, []);

  const test = useCallback(async () => {
    const response = await fetch('/api/approvals/policies/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspaceRoot, tool, kind: matchKind, subject: testSubject }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(typeof body.error === 'string' ? body.error : 'The test failed.');
      return;
    }
    setTestResult(body.decision);
  }, [matchKind, testSubject, tool, workspaceRoot]);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <p className="text-[11px] leading-relaxed text-ink/60">
        Workspace rules evaluate server-side before approval reaches the client: deny wins over allow, and any shell expression that cannot be proven falls back to ask. Questions are never auto-answered.
      </p>
      {error && <p className="rounded-lg border border-ink/10 bg-ink/[0.03] px-3 py-2 text-[11px] text-ink/70">{error}</p>}
      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">New policy</header>
        <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2">
          <input aria-label="Workspace root" placeholder="Workspace root (absolute path)" value={workspaceRoot} onInput={(e) => setWorkspaceRoot(e.currentTarget.value)} className={inputClass} />
          <input aria-label="Tool" placeholder="Tool (bash, read, *)" value={tool} onInput={(e) => setTool(e.currentTarget.value)} className={inputClass} />
          <div className="flex gap-1" role="group" aria-label="Decision">
            {(['allow', 'deny', 'ask'] as const).map((value) => (
              <button key={value} type="button" onClick={() => setDecision(value)} className={`rounded-md border px-2 py-1 text-[11px] ${decision === value ? 'border-ink/40 bg-ink/5 text-ink' : 'border-ink/15 text-ink/65'}`}>
                {value}
              </button>
            ))}
          </div>
          <div className="flex gap-1" role="group" aria-label="Match kind">
            {(['command', 'path', 'any'] as const).map((value) => (
              <button key={value} type="button" onClick={() => setMatchKind(value)} className={`rounded-md border px-2 py-1 text-[11px] ${matchKind === value ? 'border-ink/40 bg-ink/5 text-ink' : 'border-ink/15 text-ink/65'}`}>
                {value}
              </button>
            ))}
          </div>
          <input
            aria-label="Pattern"
            placeholder={matchKind === 'command' ? 'bun test' : matchKind === 'path' ? 'src/**' : 'Any tool call'}
            disabled={matchKind === 'any'}
            value={pattern}
            onInput={(e) => setPattern(e.currentTarget.value)}
            className={inputClass}
          />
          <button
            type="button"
            disabled={!workspaceRoot.trim() || !tool.trim() || (matchKind !== 'any' && !pattern.trim())}
            onClick={() => void create()}
            className="justify-self-start rounded-md border border-ink/20 px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-50"
          >
            Create policy
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">Policies</header>
        {policies.length === 0 ? (
          <p className="px-4 py-6 text-[11px] text-ink/60">No approval policies yet.</p>
        ) : (
          <ul className="divide-y divide-ink/10">
            {policies.map((policy) => (
              <li key={policy.id} className="flex items-start justify-between gap-3 px-4 py-3 text-[11px] text-ink/75">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-ink">{policy.decision} · {policy.tool} · {policy.matchKind}</div>
                  <div className="truncate font-mono text-[10px] text-ink/55">{policy.pattern || 'any'}</div>
                  <div className="truncate text-[10px] text-ink/55">{policy.workspaceRoot}</div>
                </div>
                <button type="button" onClick={() => void remove(policy.id)} className="text-[11px] text-ink/60">Delete</button>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-2 border-t border-ink/10 p-4 text-[11px] text-ink/75">
          <div className="text-xs font-medium text-ink">Test a request</div>
          <div className="flex flex-wrap gap-2">
            <input aria-label="Test subject" placeholder="Command or path" value={testSubject} onInput={(e) => setTestSubject(e.currentTarget.value)} className={`${inputClass} flex-1`} />
            <button type="button" disabled={!workspaceRoot.trim() || !testSubject.trim()} onClick={() => void test()} className="rounded-md border border-ink/20 px-3 py-1.5 text-xs text-ink disabled:opacity-50">
              Test
            </button>
          </div>
          {testResult && <p>Decision: <strong>{testResult}</strong></p>}
        </div>
      </section>
    </div>
  );
}
