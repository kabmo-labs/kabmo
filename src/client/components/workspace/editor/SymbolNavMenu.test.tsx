import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { SymbolNavMenu } from '@/client/components/workspace/editor/SymbolNavMenu';
import type { SymbolNavState } from '@/client/hooks/editor/use-symbol-nav';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { NavImplementationResult, NavSymbolResult } from '@/shared/lib/code/nav/types';

let win: Window;
let host: HTMLElement;

const RESULT: NavSymbolResult = {
  identifier: 'User',
  chain: ['User'],
  language: 'typescript',
  definitions: [{ path: 'src/app/models.ts', line: 12, column: 14, length: 4, kind: 'class' }],
  module: { specifier: './models', path: 'src/app/models.ts' },
  implementations: true,
  kind: 'interface',
  enclosing: null,
};

function state(overrides: Partial<SymbolNavState> = {}): SymbolNavState & { calls: string[] } {
  const calls: string[] = [];
  return {
    request: { line: 4, column: 9, x: 40, y: 50 },
    loading: false,
    error: null,
    result: RESULT,
    implementations: { loading: false, error: null, result: null },
    references: { loading: false, error: null, result: null },
    openAt: () => undefined,
    close: () => calls.push('close'),
    jump: (location) => calls.push(`jump:${location.path}:${location.line}`),
    openModule: (path) => calls.push(`module:${path}`),
    calls,
    ...overrides,
  };
}

function mount(next: SymbolNavState): void {
  act(() => render(h(SymbolNavMenu, { state: next }), host as never));
}

const rows = () => [...win.document.querySelectorAll('[role="menuitem"]')] as unknown as HTMLElement[];
const text = () => win.document.body.textContent ?? '';

beforeEach(() => {
  win = new Window({ url: 'http://localhost/' });
  installDomGlobals(win);
  host = win.document.createElement('div') as unknown as HTMLElement;
  win.document.body.appendChild(host as never);
});

afterEach(() => {
  if (host) act(() => render(null, host as never));
  restoreDomGlobals();
});

describe('SymbolNavMenu', () => {
  test('it lists the declarations and the module, and jumps on a row', () => {
    const next = state();
    mount(next);
    expect(text()).toContain('User');
    expect(rows().map((row) => row.textContent)).toEqual(['models.ts:12src/app/models.ts', 'Open module./models']);

    act(() => rows()[0].click());
    act(() => rows()[1].click());
    expect(next.calls).toEqual(['jump:src/app/models.ts:12', 'module:src/app/models.ts']);
  });

  test('an empty answer still states where it looked', () => {
    mount(state({ result: { ...RESULT, definitions: [], module: null, implementations: false } }));
    expect(text()).toContain('No declaration in this file or its imports.');
    expect(rows()).toEqual([]);
  });

  test('a loaded implementation list is shown without another click', () => {
    const loaded: NavImplementationResult = {
      supported: true,
      locations: [{ path: 'src/app/service.ts', line: 8, column: 7, length: 7, kind: 'class' }],
    };
    mount(state({ implementations: { loading: false, error: null, result: loaded } }));
    const labels = rows().map((row) => row.textContent);
    expect(labels).toContain('service.ts:8src/app/service.ts');
    expect(text()).toContain('Implementations');
  });

  test('references from other files are listed with a count', () => {
    mount(
      state({
        references: {
          loading: false,
          error: null,
          result: { locations: [{ path: 'src/app/service.ts', line: 12, column: 9, length: 4, kind: 'variable' }] },
        },
      }),
    );
    expect(text()).toContain('References (1)');
    expect(rows().some((row) => row.textContent?.includes('service.ts:12'))).toBe(true);
  });

  test('a loading list says so, in place', () => {
    mount(state({ implementations: { loading: true, error: null, result: null } }));
    expect(text()).toContain('Searching implementations…');
  });

  test('a supported language with no results says so', () => {
    mount(
      state({
        implementations: { loading: false, error: null, result: { supported: true, locations: [] } },
      }),
    );
    expect(text()).toContain('No implementations found.');
  });

  test('an unsupported language offers no implementation section at all', () => {
    mount(
      state({
        result: { ...RESULT, implementations: false },
        implementations: { loading: true, error: null, result: null },
      }),
    );
    expect(text()).not.toContain('Searching implementations');
    expect(text()).not.toContain('No implementations found.');
  });

  test('a function kind gets no implementation section even when the language has one', () => {
    mount(
      state({
        result: { ...RESULT, kind: 'function' },
        implementations: { loading: true, error: null, result: null },
      }),
    );
    expect(text()).not.toContain('Searching implementations');
  });
});
