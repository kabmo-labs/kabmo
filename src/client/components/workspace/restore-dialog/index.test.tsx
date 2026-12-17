/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The restore dialog against a stubbed HTTP endpoint: dry-run on open, the
 * write/delete/conflict list, explicit per-conflict choices, the gap
 * acknowledgement, apply carrying the preview digest, and a 409 plan-changed
 * response replacing the plan before the next confirm.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { RestoreDialog } from '@/client/components/workspace/restore-dialog';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const originalFetch = Bun.fetch;
let container: HTMLElement;
let calls: Array<{ url: string; body: Record<string, unknown> }> = [];
let handler: (body: Record<string, unknown>) => Response = () => Response.json({});

beforeAll(() => installDomGlobals(new Window({ url: 'http://localhost' })));
afterAll(() => restoreDomGlobals());

beforeEach(() => {
  calls = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
    calls.push({ url, body });
    return handler(body);
  }) as unknown as typeof fetch;
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  render(null, container);
  container.remove();
});

async function settle(): Promise<void> {
  await act(async () => {
    const tick = Promise.withResolvers<void>();
    setTimeout(tick.resolve, 0);
    await tick.promise;
  });
}

function byText(text: string): HTMLElement {
  const found = [...container.querySelectorAll('button')].find((button) => button.textContent?.trim() === text);
  if (!found) throw new Error(`no button "${text}" in ${container.innerHTML}`);
  return found as HTMLElement;
}

const CONFLICT_PLAN = {
  success: true,
  direction: 'before',
  planDigest: 'digest-1',
  complete: true,
  summary: { writes: 1, deletes: 1, mkdirs: 0, skips: 0, conflicts: 1, backups: 0 },
  actions: [
    { kind: 'write', path: '/repo/a.ts', displayPath: 'a.ts', digest: 'da', bytes: 5, hasPriorContent: true },
    { kind: 'delete', path: '/repo/b.ts', displayPath: 'b.ts', hasPriorContent: true },
    {
      kind: 'conflict', path: '/repo/c.ts', displayPath: 'c.ts',
      reason: 'current-drifted', detail: 'c.ts changed after the run.',
      currentExists: true, expectedExists: true,
    },
  ],
  gaps: [],
};

describe('RestoreDialog', () => {
  test('lists writes, deletes and conflicts, requires a choice, then applies with the digest', async () => {
    handler = (body) => {
      if (body.mode === 'dry-run') return Response.json(CONFLICT_PLAN);
      return Response.json({ ...CONFLICT_PLAN, success: true, mode: 'apply', applied: CONFLICT_PLAN.actions.slice(0, 2) });
    };
    const closed: number[] = [];
    const applied: number[] = [];
    await act(async () => {
      render(h(RestoreDialog, {
        sessionId: 's1',
        scope: { path: '/repo/c.ts', from: 1, to: 2 },
        title: 'Restore file?',
        onClose: () => closed.push(1),
        onApplied: () => applied.push(1),
      }), container);
    });
    await settle();

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('/api/sessions/s1/changes/restore');
    expect(calls[0]?.body).toMatchObject({ mode: 'dry-run', direction: 'before', path: '/repo/c.ts', from: 1, to: 2 });
    expect(container.textContent).toContain('a.ts');
    expect(container.textContent).toContain('b.ts');
    expect(container.textContent).toContain('c.ts changed after the run.');
    expect(container.textContent).toContain('Save backup (.restore-backup-*)');
    expect(byText('Restore').hasAttribute('disabled')).toBe(true);

    await act(async () => { byText('Overwrite').click(); });
    expect(byText('Restore').hasAttribute('disabled')).toBe(false);

    await act(async () => { byText('Restore').click(); });
    await settle();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.body).toMatchObject({
      mode: 'apply',
      direction: 'before',
      planDigest: 'digest-1',
      path: '/repo/c.ts',
      from: 1,
      to: 2,
      choices: { '/repo/c.ts': 'overwrite' },
    });
    expect(applied).toHaveLength(1);
    expect(closed).toHaveLength(1);
  });

  test('journal gaps need the acknowledgement checkbox before apply sends allowIncomplete', async () => {
    handler = (body) => {
      if (body.mode === 'dry-run') {
        return Response.json({
          success: true,
          direction: 'before',
          planDigest: 'digest-gap',
          complete: false,
          summary: { writes: 1, deletes: 0, mkdirs: 0, skips: 0, conflicts: 0, backups: 0 },
          actions: [{ kind: 'write', path: '/repo/a.ts', displayPath: 'a.ts', digest: 'da', bytes: 2, hasPriorContent: true }],
          gaps: [{ at: 10, reason: 'opaque-command', detail: 'bun run format' }],
        });
      }
      return Response.json({ success: true, mode: 'apply', planDigest: 'digest-gap', actions: [], gaps: [] });
    };
    await act(async () => {
      render(h(RestoreDialog, { sessionId: 's1', scope: { from: 1, to: 2 }, onClose: () => {} }), container);
    });
    await settle();
    expect(container.textContent).toContain('bun run format');
    expect(byText('Restore').hasAttribute('disabled')).toBe(true);

    const checkbox = container.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
    expect(checkbox).not.toBeNull();
    await act(async () => {
      checkbox!.checked = true;
      checkbox!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(byText('Restore').hasAttribute('disabled')).toBe(false);

    await act(async () => { byText('Restore').click(); });
    await settle();
    expect(calls[1]?.body).toMatchObject({ mode: 'apply', planDigest: 'digest-gap', allowIncomplete: true });
  });

  test('a missing blob sentence blocks apply and is shown in the dialog', async () => {
    handler = (body) => {
      if (body.mode === 'dry-run') {
        return Response.json({
          success: true,
          direction: 'before',
          planDigest: 'digest-missing',
          complete: true,
          summary: { writes: 0, deletes: 0, mkdirs: 0, skips: 1, conflicts: 0, backups: 0 },
          actions: [{
            kind: 'skip', path: '/repo/huge.ts', displayPath: 'huge.ts', reason: 'missing-blob',
            detail: 'The journal did not capture the previous content of huge.ts: too large.',
          }],
          gaps: [],
        });
      }
      return Response.json({ error: 'unexpected apply' }, { status: 409 });
    };
    await act(async () => {
      render(h(RestoreDialog, { sessionId: 's1', scope: { path: '/repo/huge.ts' }, onClose: () => {} }), container);
    });
    await settle();
    expect(container.textContent).toContain('The journal did not capture the previous content of huge.ts: too large.');
    expect(byText('Restore').hasAttribute('disabled')).toBe(true);
  });

  test('a 409 plan-changed response replaces the preview and lets the user confirm the fresh digest', async () => {
    handler = (body) => {
      if (body.mode === 'dry-run') {
        return Response.json({
          success: true,
          direction: 'before',
          planDigest: 'digest-old',
          complete: true,
          summary: { writes: 1, deletes: 0, mkdirs: 0, skips: 0, conflicts: 0, backups: 0 },
          actions: [{ kind: 'write', path: '/repo/a.ts', displayPath: 'a.ts', digest: 'da', bytes: 2 }],
          gaps: [],
        });
      }
      if (body.planDigest === 'digest-old') {
        return new Response(JSON.stringify({
          error: 'The workspace or journal changed since the preview. Review the new plan and try again.',
          code: 'plan-changed',
          planDigest: 'digest-new',
          complete: true,
          summary: { writes: 1, deletes: 0, mkdirs: 0, skips: 0, conflicts: 0, backups: 0 },
          actions: [{ kind: 'write', path: '/repo/new.ts', displayPath: 'new.ts', digest: 'dn', bytes: 2 }],
          gaps: [],
        }), { status: 409, headers: { 'content-type': 'application/json' } });
      }
      return Response.json({ success: true, mode: 'apply', planDigest: 'digest-new', actions: [], gaps: [] });
    };
    let closed = 0;
    await act(async () => {
      render(h(RestoreDialog, {
        sessionId: 's1', scope: { path: '/repo/a.ts' }, onClose: () => { closed += 1; },
      }), container);
    });
    await settle();
    await act(async () => { byText('Restore').click(); });
    await settle();

    expect(container.textContent).toContain('Review the new plan');
    expect(container.textContent).toContain('new.ts');
    expect(closed).toBe(0);
    expect(byText('Restore').hasAttribute('disabled')).toBe(false);

    await act(async () => { byText('Restore').click(); });
    await settle();
    expect(calls.at(-1)?.body).toMatchObject({ mode: 'apply', planDigest: 'digest-new' });
    expect(closed).toBe(1);
  });
});
