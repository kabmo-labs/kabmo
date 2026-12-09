import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { useSymbolNav, type SymbolNavState } from '@/client/hooks/editor/use-symbol-nav';
import { getLineReveal, setLineReveal } from '@/client/lib/line-reveal';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { NavSymbolResult } from '@/shared/lib/code/nav/types';

let win: Window;
let host: HTMLElement;
let latest: SymbolNavState;

const ANSWER: NavSymbolResult = {
  identifier: 'User',
  chain: ['User'],
  language: 'typescript',
  definitions: [{ path: 'src/app/models.ts', line: 1, column: 14, length: 4, kind: 'class' }],
  module: { specifier: './models', path: 'src/app/models.ts' },
  implementations: true,
  kind: 'interface',
  enclosing: null,
};

function mount(options: { path: string; root?: string | null; repo?: string | null }): void {
  function Probe() {
    latest = useSymbolNav(options);
    return null;
  }
  act(() => render(h(Probe, {}), host as never));
}

/** Drain the promise chain a request built, without binding to the clock. */
async function settle(): Promise<void> {
  await act(async () => {
    for (let tick = 0; tick < 8; tick += 1) await Promise.resolve();
  });
}

function stubFetch(handler: (url: string) => Response): void {
  globalThis.fetch = (async (input: RequestInfo | URL) => handler(String(input))) as typeof fetch;
}

beforeAll(() => {
  win = new Window({ url: 'http://localhost' });
  installDomGlobals(win);
});

afterEach(() => {
  if (host) act(() => render(null, host as never));
  host?.remove();
  setLineReveal(null);
  restoreDomGlobals();
  win = new Window({ url: 'http://localhost' });
  installDomGlobals(win);
});

afterAll(() => {
  restoreDomGlobals();
});

describe('useSymbolNav', () => {
  test('a click resolves the identifier and offers its module', async () => {
    host = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.appendChild(host as never);
    stubFetch((url) =>
      new Response(
        JSON.stringify(
          url.includes('/implementations')
            ? { supported: true, locations: [] }
            : url.includes('/references')
              ? { locations: [] }
              : ANSWER,
        ),
        { status: 200 },
      ),
    );
    mount({ path: 'src/app/service.ts', root: '/w', repo: '.' });

    act(() => latest.openAt({ line: 2, column: 4, x: 20, y: 30 }));
    expect(latest.loading).toBe(true);
    await settle();

    expect(latest.result).toEqual(ANSWER);
    expect(latest.loading).toBe(false);
    expect(latest.request).toEqual({ line: 2, column: 4, x: 20, y: 30 });
  });

  test('a null answer closes the menu instead of drawing an empty one', async () => {
    host = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.appendChild(host as never);
    stubFetch(() => new Response('null', { status: 200 }));
    mount({ path: 'src/app/service.ts' });

    act(() => latest.openAt({ line: 1, column: 1, x: 1, y: 1 }));
    await settle();

    expect(latest.request).toBeNull();
    expect(latest.result).toBeNull();
  });

  test('a failed request says so and keeps the menu open', async () => {
    host = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.appendChild(host as never);
    stubFetch(() => new Response(JSON.stringify({ error: 'nope' }), { status: 500 }));
    mount({ path: 'src/app/service.ts' });

    act(() => latest.openAt({ line: 1, column: 1, x: 1, y: 1 }));
    await settle();

    expect(latest.error).toBe('nope');
    expect(latest.request).not.toBeNull();
  });

  test('a jump to another file publishes the reveal before opening it', async () => {
    host = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.appendChild(host as never);
    stubFetch((url) =>
      new Response(
        JSON.stringify(
          url.includes('/implementations')
            ? { supported: true, locations: [] }
            : url.includes('/references')
              ? { locations: [] }
              : ANSWER,
        ),
        { status: 200 },
      ),
    );
    mount({ path: 'src/app/service.ts', root: '/w' });

    const opened: string[] = [];
    win.addEventListener('omp:open-file', (event) => {
      opened.push((event as unknown as CustomEvent<{ path: string }>).detail.path);
      // The reveal is already published when the tab switch is dispatched.
      expect(getLineReveal()?.path).toBe('src/app/models.ts');
    });

    act(() => latest.openAt({ line: 2, column: 4, x: 20, y: 30 }));
    await settle();
    act(() => latest.jump(ANSWER.definitions[0]));

    expect(getLineReveal()).toEqual({ path: 'src/app/models.ts', line: 1, column: 14, length: 4 });
    expect(opened).toEqual(['src/app/models.ts']);
    expect(latest.request).toBeNull();
  });

  test('a same-file jump places the reveal without opening a tab', async () => {
    host = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.appendChild(host as never);
    mount({ path: 'src/app/models.ts' });

    let opened = 0;
    win.addEventListener('omp:open-file', () => {
      opened += 1;
    });

    act(() => latest.jump(ANSWER.definitions[0]));
    expect(getLineReveal()?.path).toBe('src/app/models.ts');
    expect(opened).toBe(0);
  });

  test('an interface loads its implementations with the symbol', async () => {
    host = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.appendChild(host as never);
    const requested: string[] = [];
    stubFetch((url) => {
      requested.push(url);
      if (url.includes('/implementations')) {
        return new Response(
          JSON.stringify({ supported: true, locations: [{ path: 'src/app/service.ts', line: 8, column: 7, length: 7, kind: 'class' }] }),
          { status: 200 },
        );
      }
      if (url.includes('/references')) return new Response(JSON.stringify({ locations: [] }), { status: 200 });
      return new Response(JSON.stringify(ANSWER), { status: 200 });
    });
    mount({ path: 'src/app/service.ts' });

    act(() => latest.openAt({ line: 2, column: 4, x: 20, y: 30 }));
    await settle();

    expect(requested.filter((url) => url.includes('/implementations')).length).toBe(1);
    expect(latest.implementations.result?.locations.map((entry) => entry.path)).toEqual(['src/app/service.ts']);
  });

  test('an interface method asks for its enclosing type and carries the member', async () => {
    host = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.appendChild(host as never);
    const requested: string[] = [];
    stubFetch((url) => {
      requested.push(url);
      if (url.includes('/implementations')) {
        return new Response(JSON.stringify({ supported: true, locations: [] }), { status: 200 });
      }
      if (url.includes('/references')) return new Response(JSON.stringify({ locations: [] }), { status: 200 });
      return new Response(JSON.stringify({ ...ANSWER, identifier: 'run', kind: 'method', enclosing: 'Handler' }), {
        status: 200,
      });
    });
    mount({ path: 'src/app/service.ts' });

    act(() => latest.openAt({ line: 2, column: 4, x: 20, y: 30 }));
    await settle();

    const implUrl = requested.find((url) => url.includes('/implementations')) ?? '';
    const params = new URL(implUrl, 'http://localhost').searchParams;
    expect(params.get('name')).toBe('Handler');
    expect(params.get('member')).toBe('run');
  });

  test('references are listed from the other files that use the name', async () => {
    host = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.appendChild(host as never);
    const requested: string[] = [];
    stubFetch((url) => {
      requested.push(url);
      if (url.includes('/references')) {
        return new Response(
          JSON.stringify({
            locations: [
              { path: 'src/app/service.ts', line: 12, column: 9, length: 4, kind: 'variable' },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/implementations')) return new Response(JSON.stringify({ supported: false, locations: [] }), { status: 200 });
      return new Response(JSON.stringify({ ...ANSWER, kind: 'function' }), { status: 200 });
    });
    mount({ path: 'src/app/models.ts' });

    act(() => latest.openAt({ line: 1, column: 14, x: 20, y: 30 }));
    await settle();

    expect(requested.some((url) => url.includes('/references'))).toBe(true);
    expect(latest.references.result?.locations.map((entry) => `${entry.path}:${entry.line}`)).toEqual([
      'src/app/service.ts:12',
    ]);
  });

  test('a function kind never asks for implementations', async () => {
    host = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.appendChild(host as never);
    const requested: string[] = [];
    stubFetch((url) => {
      requested.push(url);
      return new Response(JSON.stringify({ ...ANSWER, kind: 'function' }), { status: 200 });
    });
    mount({ path: 'src/app/service.ts' });

    act(() => latest.openAt({ line: 2, column: 4, x: 20, y: 30 }));
    await settle();

    expect(requested.some((url) => url.includes('/implementations'))).toBe(false);
    expect(latest.implementations.result).toBeNull();
  });
});
