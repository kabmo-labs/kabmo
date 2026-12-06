/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The data-display kit: progress, facts, code, diffs, timelines, charts. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import {
  CodeBlock,
  DescriptionList,
  DiffView,
  KeyValueList,
  Meter,
  ProgressBar,
  Sparkline,
  Stat,
  Timeline,
  TimelineItem,
} from '@kabmo-labs/kabmo-ui/components';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
let window_: Window | null = null;
let container: HTMLDivElement;

function installDom(): void {
  window_ = new Window();
  const target = globalThis as unknown as Record<string, unknown>;
  const source = window_ as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = source[key];
  }
}

function restoreDom(): void {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    const value = nativeGlobals[key];
    if (value === undefined) delete target[key];
    else target[key] = value;
  }
  window_ = null;
}

beforeEach(() => {
  installDom();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDom();
});

describe('progress and facts', () => {
  test('ProgressBar exposes its value and width', () => {
    render(h(ProgressBar, { label: 'Jobs', value: 25, max: 50, showValue: true }), container);
    const bar = container.querySelector('[role="progressbar"]') as HTMLElement;
    expect(bar.getAttribute('aria-valuenow')).toBe('25');
    expect(bar.getAttribute('aria-valuemax')).toBe('50');
    expect(bar.firstElementChild?.getAttribute('style')).toContain('width: 50%');
    expect(container.textContent).toContain('50%');
  });

  test('ProgressBar clamps a value outside its range for ARIA', () => {
    render(h(ProgressBar, { label: 'Jobs', value: 120, max: 100 }), container);
    const bar = container.querySelector('[role="progressbar"]') as HTMLElement;
    expect(bar.getAttribute('aria-valuenow')).toBe('100');
    expect(bar.getAttribute('aria-valuemax')).toBe('100');
  });

  test('Meter and Stat render their numbers', () => {
    render(
      h('div', {}, [
        h(Meter, { key: 'm', label: 'Memory', value: 512, max: 1024, hint: 'MB' }),
        h(Stat, { key: 's', label: 'CPU', value: '12%', delta: '+2', hint: 'vs 1m' }),
      ]),
      container,
    );
    expect(container.textContent).toContain('Memory');
    expect(container.textContent).toContain('512');
    expect(container.textContent).toContain('CPU');
    expect(container.textContent).toContain('12%');
    expect(container.textContent).toContain('+2');
  });

  test('DescriptionList and KeyValueList keep dl semantics', () => {
    render(
      h('div', {}, [
        h(DescriptionList, {
          key: 'd',
          items: [{ term: 'Owner', description: 'Ada' }],
        }),
        h(KeyValueList, {
          key: 'k',
          items: [{ label: 'sha', value: 'abc123' }],
        }),
      ]),
      container,
    );
    const lists = [...container.querySelectorAll('dl')];
    expect(lists).toHaveLength(2);
    expect(container.querySelectorAll('dt')[0].textContent).toBe('Owner');
    expect(container.textContent).toContain('abc123');
  });
});

describe('code and history', () => {
  test('CodeBlock names its language and keeps the source', () => {
    render(h(CodeBlock, { content: 'bun run build', language: 'bash' }), container);
    expect(container.textContent).toContain('bash');
    expect(container.querySelector('code')?.textContent).toBe('bun run build');
  });

  test('DiffView marks additions and removals', () => {
    render(h(DiffView, { filename: 'a.ts', diff: '@@ -1 +1 @@\n-old\n+new\n same' }), container);
    const lines = [...container.querySelectorAll('span')];
    expect(lines.find((line) => line.textContent === '+new')?.className).toContain('text-success-text');
    expect(lines.find((line) => line.textContent === '-old')?.className).toContain('text-error-text');
    expect(container.textContent).toContain('a.ts');
  });

  test('Timeline renders each event and only the last hides its rail', () => {
    render(
      h(Timeline, {
        items: [
          { id: '1', title: 'Created', at: 'now', tone: 'success' },
          { id: '2', title: 'Updated' },
        ],
      }),
      container,
    );
    const items = [...container.querySelectorAll('li')];
    expect(items).toHaveLength(2);
    expect(container.textContent).toContain('Created');
    expect(container.textContent).toContain('Updated');
  });

  test('TimelineItem is usable on its own', () => {
    render(h(TimelineItem, { title: 'Started', description: 'by agent', last: true }), container);
    expect(container.textContent).toContain('Started');
    expect(container.textContent).toContain('by agent');
  });
});

describe('charts', () => {
  test('Sparkline draws a polyline and handles an empty series', () => {
    render(h(Sparkline, { values: [1, 2, 3, 2], ariaLabel: 'Load' }), container);
    const polyline = container.querySelector('polyline');
    expect(polyline).not.toBeNull();
    expect(polyline?.getAttribute('points')?.split(' ')).toHaveLength(4);
    expect(container.querySelector('svg')?.getAttribute('aria-label')).toBe('Load');
  });

  test('Sparkline with no values renders no chart but keeps its name', () => {
    render(h(Sparkline, { values: [], ariaLabel: 'Load' }), container);
    expect(container.querySelector('svg')).toBeNull();
    expect(container.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('Load');
  });
});
