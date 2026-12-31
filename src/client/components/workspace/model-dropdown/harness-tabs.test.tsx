/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's harness tabs.
 *
 * The behaviour that matters is what a user is TOLD, because the alternative is
 * a control that looks available and refuses:
 *
 *  - a harness that cannot run here is disabled AND carries the agent's own
 *    reason (`mcode login`, `executable not found (command: pi)`);
 *  - the strip only exists while the chat is choosing its harness; `Panel` hides
 *    it once a transcript (or a fork) owns the agent, so no dead tab is drawn;
 *  - the active tab is marked for assistive tech, not by colour alone.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import { HarnessTabs, harnessBlock, harnessBlockedReason, harnessTabTitle } from '@/client/components/workspace/model-dropdown/HarnessTabs';
import { HARNESS_GLYPH_SIZE } from '@/client/components/common/harness-glyph';
import type { HarnessSummary } from '@kabmo-labs/kabmo-app-contracts/harness';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event', 'MouseEvent', 'KeyboardEvent'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};

let container: HTMLElement;

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (nativeGlobals[key] === undefined) delete target[key];
    else target[key] = nativeGlobals[key];
  }
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
});

function summary(id: string, overrides: Partial<HarnessSummary> = {}): HarnessSummary {
  return { id, label: id, transport: 'acp', canLaunch: true, enabled: true, probe: null, ...overrides };
}

const probeBlocked = (reason: string) => ({
  harness: 'claude',
  capabilities: {
    configModel: 0, configThinking: 0, configMode: 0, modeValues: [],
    loadSession: false, listSessions: false, forkSession: false, deleteSession: false,
    resumeSession: false, closeSession: false, titleSession: false, hasUsage: false, hasPlan: false,
    steerMode: null, blocked: reason,
  },
  models: [], thinking: [], modes: [], probedAt: Date.now(),
});

async function mount(node: preact.ComponentChild) {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(node, container);
  });
  return container;
}

describe('harness tabs', () => {
  test('a runnable harness is a selectable tab', async () => {
    const picked: string[] = [];
    const el = await mount(h(HarnessTabs, {
      harnesses: [summary('omp-rpc'), summary('claude')],
      active: 'omp-rpc',
      onSelect: (id: string) => picked.push(id),
    }));
    const tabs = el.querySelectorAll('[role="tab"]');
    expect(tabs).toHaveLength(2);
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    await act(async () => {
      (tabs[1] as HTMLElement).click();
    });
    expect(picked).toEqual(['claude']);
  });

  test('the selected tab is filled and barred, the others are neither', async () => {
    const el = await mount(h(HarnessTabs, {
      harnesses: [summary('omp-rpc'), summary('claude')],
      active: 'omp-rpc',
      onSelect: () => {},
    }));
    const [active, idle] = Array.from(el.querySelectorAll('[role="tab"]')) as HTMLElement[];
    // The tint, not `bg-paper`: the strip sits on a translucent popover, so a
    // paper fill was ~2% off it on the light palettes and selection vanished.
    expect(active.className).toContain('bg-ink/10');
    expect(idle.className).not.toContain('bg-ink/10');
    // The indicator is a real element; the arbitrary inset shadow it replaced
    // computed to the transparent default and painted nothing.
    expect(active.querySelector('span.bg-ink')).not.toBeNull();
    expect(idle.querySelector('span.bg-ink')).toBeNull();
  });

  test('an uninstalled harness is marked unusable, keeps its reason, and opens the fix', async () => {
    const fixes: string[] = [];
    const el = await mount(h(HarnessTabs, {
      harnesses: [summary('pi', { canLaunch: false, unavailable: '`pi` is not installed', install: 'npm i -g pi-acp' })],
      active: null,
      onSelect: () => {},
      onFix: (id: string) => fixes.push(id),
    }));
    const tab = el.querySelector('[role="tab"]') as HTMLButtonElement;
    // `aria-disabled`, never the native attribute: measured in Chromium, a
    // `<button disabled>` never shows its `title` and never delivers a click, so
    // the reason — the whole point of a blocked tab — was unreachable.
    expect(tab.disabled).toBe(false);
    expect(tab.getAttribute('aria-disabled')).toBe('true');
    expect(tab.getAttribute('title')).toContain('not installed');
    expect(tab.getAttribute('title')).toContain('npm i -g pi-acp');
    await act(async () => {
      tab.click();
    });
    expect(fixes).toEqual(['pi']);
  });

  test("a probe's own refusal becomes the tab's reason", async () => {
    const blocked = summary('claude', { probe: probeBlocked('Authentication required: Run `mcode login` and try again.') });
    expect(harnessBlockedReason(blocked)).toContain('mcode login');
  });

  test('the built-in transport is never blocked, even with a cached refusal', () => {
    // `omp` over RPC is the default every session already runs on. A probe of it
    // can only answer "no launch command is configured" — there is no agent to
    // spawn — and that record, once cached, painted a ⚠ over the tab and
    // DISABLED it, so the default harness could not be selected at all.
    const poisoned = summary('omp-rpc', {
      builtIn: true,
      probe: probeBlocked('No launch command is configured for this harness'),
    });
    expect(harnessBlockedReason(poisoned)).toBeNull();
  });

  test('the built-in tab stays clickable and carries no warning mark', async () => {
    const picked: string[] = [];
    const el = await mount(h(HarnessTabs, {
      harnesses: [
        summary('omp-rpc', { builtIn: true, probe: probeBlocked('No launch command is configured for this harness') }),
        summary('claude'),
      ],
      active: 'claude',
      onSelect: (id: string) => picked.push(id),
    }));
    const tab = el.querySelectorAll('[role="tab"]')[0] as HTMLButtonElement;
    expect(tab.disabled).toBe(false);
    expect(tab.getAttribute('aria-disabled')).toBe('false');
    expect(tab.textContent).not.toContain('⚠');
    await act(async () => {
      tab.click();
    });
    expect(picked).toEqual(['omp-rpc']);
  });

  test('a tab with nothing wrong answers with the agent it would start', () => {
    const probed = summary('claude', {
      probe: {
        ...probeBlocked(''),
        capabilities: { ...probeBlocked('').capabilities, blocked: undefined, agentName: 'claude-code', agentVersion: '2.0.1' },
      },
    });
    expect(harnessTabTitle(probed, { block: null })).toBe('claude · claude-code 2.0.1');
    // No probe yet: the label, not a fabricated build string.
    expect(harnessTabTitle(summary('codex'), { block: null })).toBe('codex');
  });

  test('a blocked tab states the block, never the label', () => {
    const blocked = summary('pi', { canLaunch: false, unavailable: '`pi` is not installed', install: 'npm i -g pi-acp' });
    const title = harnessTabTitle(blocked, { block: { reason: '`pi` is not installed', fix: 'npm i -g pi-acp' } });
    // The block comes FIRST: only the block means anything about this harness.
    expect(title.startsWith('pi: `pi` is not installed')).toBe(true);
    expect(title).toContain('npm i -g pi-acp');
  });

  test('an agent that answered with a refusal is never told to install itself', () => {
    // Measured in the running picker: `codex` was blocked with "Authentication
    // required" and the tab appended `npm i -g @agentclientprotocol/codex-acp`
    // — telling the user to install a program that had just replied. A probe
    // refusal means the binary RAN, so only a missing launch gets install advice.
    const refused = summary('codex', {
      canLaunch: true,
      install: 'npm i -g @agentclientprotocol/codex-acp',
      probe: probeBlocked('Authentication required'),
    });
    const title = harnessTabTitle(refused, { block: harnessBlock(refused) });
    expect(title).toContain('Authentication required');
    expect(title).not.toContain('install');
  });

  test('a tab is the mark alone, so the mark carries the name', async () => {
    const el = await mount(h(HarnessTabs, {
      harnesses: [summary('codex')],
      active: 'codex',
      onSelect: () => {},
    }));
    const tab = el.querySelector('[role="tab"]') as HTMLElement;
    // No visible label: the tab's textContent is empty, and the accessible name
    // is the harness's own label. Asserting only "the glyph is there" would pass
    // with a label beside it, which is the state this replaced.
    expect(tab.textContent?.trim()).toBe('');
    expect(tab.getAttribute('aria-label')).toBe('codex');
    expect(el.querySelector('[data-harness="codex"]')).not.toBeNull();
  });

  test('the tab mark is the SAME size as the harness mark in the model list', async () => {
    const el = await mount(h(HarnessTabs, {
      harnesses: [summary('codex')],
      active: 'codex',
      onSelect: () => {},
    }));
    // The tab selects a list whose rows carry a 12px mark; a larger tab mark
    // drew the same agent at two sizes on one surface.
    expect(el.querySelector('svg')?.getAttribute('width')).toBe(String(HARNESS_GLYPH_SIZE.compact));
  });

  test('the mark inside a tab is DECORATION, so the tab keeps its own tooltip', async () => {
    // Measured: hovering a tab announced the glyph's generic "Session runs on
    // claude" and never the tab's own sentence — a nested `title` is the one the
    // browser shows, and it sits INSIDE the button.
    const el = await mount(h(HarnessTabs, {
      harnesses: [summary('omp-rpc', { label: 'omp' }), summary('claude')],
      active: 'omp-rpc',
      onSelect: () => {},
    }));
    const claude = el.querySelectorAll('[role="tab"]')[1] as HTMLElement;
    const mark = claude.querySelector('[data-harness="claude"]') as HTMLElement;
    expect(mark.getAttribute('title')).toBeNull();
    expect(mark.getAttribute('role')).toBeNull();
    expect(mark.getAttribute('aria-hidden')).toBe('true');
    // The name lives on the BUTTON, not on the mark inside it.
    expect(claude.getAttribute('title')).toBe('claude');
  });

  test('a selectable tab keeps the pointer, never the prohibition', async () => {
    const el = await mount(h(HarnessTabs, {
      harnesses: [summary('omp-rpc', { label: 'omp' }), summary('claude')],
      active: 'omp-rpc',
      onSelect: () => {},
    }));
    for (const tab of el.querySelectorAll('[role="tab"]')) {
      expect(tab.className).toContain('cursor-pointer');
      expect(tab.className).not.toContain('cursor-not-allowed');
    }
  });

  test('a blocked tab is dimmed and keeps its name, since no word is left to mute', async () => {
    const el = await mount(h(HarnessTabs, {
      harnesses: [summary('pi', { canLaunch: false, unavailable: '`pi` is not installed' })],
      active: null,
      onSelect: () => {},
    }));
    const tab = el.querySelector('[role="tab"]') as HTMLElement;
    expect(tab.getAttribute('aria-label')).toBe('pi');
    // Opacity, not a colour: the colour mode's brand hue outranks any `text-ink`
    // class on the mark, so a hue-only mute would look ready under `color`.
    expect(tab.querySelector('span[data-harness]')?.className).toContain('opacity-40');
    expect(tab.textContent).toContain('⚠');
  });

  test('the strip scrolls horizontally and never vertically', async () => {
    const el = await mount(h(HarnessTabs, {
      harnesses: [summary('omp-rpc'), summary('claude')],
      active: 'omp-rpc',
      onSelect: () => {},
    }));
    const strip = el.querySelector('[role="tablist"]') as HTMLElement;
    // Horizontal pan is the strip's one axis.
    expect(strip.className).toContain('overflow-x-auto');
    // `overflow-x-auto` computes `overflow-y: auto`. Without the explicit
    // `hidden`, a browser whose styled 8px scrollbar takes layout space shrank
    // the band's content box to 40px while a `tap-chip` tab stays 44px — 4px
    // of vertical overflow and a scrollbar painted over the marks (measured).
    expect(strip.className).toContain('overflow-y-hidden');
    expect(strip.className).toContain('no-scrollbar');
    expect(strip.className).not.toContain('scrollbar-overlay-container');
  });

  test('no harnesses draws nothing rather than an empty strip', async () => {
    const el = await mount(h(HarnessTabs, { harnesses: [], active: null, onSelect: () => {} }));
    expect(el.querySelector('[role="tablist"]')).toBeNull();
  });
});
