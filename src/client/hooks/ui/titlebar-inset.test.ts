/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The shell's left inset, published for CSS.
 *
 * The floating app-name card starts where the shell's own window controls end,
 * and that geometry is the stylesheet's job (the chrome style can change without
 * a re-render). The failure this pins is silent: a missing property leaves
 * `var(--titlebar-inset-left, 0px)` at `0px`, so the card is drawn UNDER the
 * traffic lights exactly as before the fix.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { applyTitlebarInset, TITLEBAR_INSET_LEFT_VAR } from '@/client/hooks/ui/titlebar-inset';
import type { DesktopInfo } from '@/client/lib/shell/desktop';

/** The REAL desktop shape: macOS and Linux post through the handler iOS uses. */
function withShell(identity: DesktopInfo | null) {
  window.__kabmoCall = async () => null;
  window.webkit = { messageHandlers: { kabmo: { postMessage: () => {} } } };
  if (identity) window.__kabmoDesktop = identity;
  else delete window.__kabmoDesktop;
}

describe('titlebar inset property', () => {
  beforeEach(() => {
    installDomGlobals(new Window({ url: 'http://localhost' }) as never);
  });

  afterEach(() => {
    restoreDomGlobals();
  });

  test('macOS publishes the traffic lights’ width', () => {
    withShell({ platform: 'macos', shellVersion: '0.1.0', overlayTitlebar: true, trafficLightInset: '5rem' });
    applyTitlebarInset();
    expect(document.documentElement.style.getPropertyValue(TITLEBAR_INSET_LEFT_VAR)).toBe('5rem');
  });

  test('a browser leaves the PWA overlay arithmetic, which is 0px without WCO', () => {
    withShell(null);
    applyTitlebarInset();
    expect(document.documentElement.style.getPropertyValue(TITLEBAR_INSET_LEFT_VAR)).toBe('env(titlebar-area-x, 0px)');
  });

  test('a shell that reports no inset invents none', () => {
    withShell({ platform: 'windows', shellVersion: '0.1.0', overlayTitlebar: true, windowControls: true });
    applyTitlebarInset();
    expect(document.documentElement.style.getPropertyValue(TITLEBAR_INSET_LEFT_VAR)).toBe('env(titlebar-area-x, 0px)');
  });
});