/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The host chrome a `chrome: 'host'` panel is rendered inside.
 *
 * The property under test is ownership: the TITLE row is the host's, and the
 * plugin component is only the body below it. A wrapper that let the plugin
 * draw another title would put two headers on the panel; one that dropped the
 * child would render chrome over nothing.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { PluginPanelChrome } from '@/client/components/workspace/plugin-panel/chrome';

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

describe('PluginPanelChrome', () => {
  test('draws the title once and gives the component the body', () => {
    render(
      h(PluginPanelChrome, {
        panelId: 'plugin:demo:rightPanel',
        title: 'Demo',
        showTitle: true,
        children: h('p', { id: 'plugin-body' }, 'body'),
      }),
      container,
    );

    const headers = container.querySelectorAll('header');
    expect(headers).toHaveLength(1);
    expect(headers[0]?.textContent).toContain('Demo');
    expect(container.querySelector('#plugin-body')).not.toBeNull();
  });

  test('the phone hides only the name row, not the body', () => {
    render(
      h(PluginPanelChrome, {
        panelId: 'plugin:demo:rightPanel',
        title: 'Demo',
        showTitle: false,
        children: h('p', { id: 'plugin-body' }, 'body'),
      }),
      container,
    );

    expect(container.textContent).not.toContain('Demo');
    expect(container.querySelector('#plugin-body')).not.toBeNull();
  });
});
