/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's Pause/Resume control for omp 19.9.2's user pause gate.
 *
 * It rides the shared mode slice (`paused` / `onTogglePause`), is offered only
 * while a run is in flight or the gate is already on, and left of Stop so the
 * phone's bottom-right corner stays Stop's.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ComposerToolbar } from '@/client/components/workspace/chat-timeline/chat-input/Toolbar';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  render(null, container);
  container?.remove();
  restoreDomGlobals();
});

afterAll(() => restoreDomGlobals());

const STOPS = '[title="Stop generation"]';
const PAUSE = '[aria-label="Pause agents"]';
const RESUME = '[aria-label="Resume agents"]';

interface Options {
  isGenerating: boolean;
  chatRunning?: boolean;
  isMobile?: boolean;
  paused?: boolean;
  onStop?: () => void;
  onTogglePause?: () => void;
}

async function mount({ isGenerating, chatRunning, isMobile = false, paused, onStop, onTogglePause }: Options): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  const modes = {
    plan: false,
    goal: false,
    goalOpen: false,
    goalRecord: null,
    goalContinuation: null,
    goalEvaluating: false,
    goalArm: null,
    disarmGoal: () => {},
    pending: false,
    planAvailable: false,
    goalAvailable: false,
    error: null,
    clearError: () => {},
    onTogglePlan: () => {},
    onGoalAction: async () => ({ ok: true as const }),
    ...(paused !== undefined ? { paused } : {}),
    ...(onTogglePause ? { onTogglePause } : {}),
  };
  await act(async () => {
    render(
      h(ComposerToolbar, {
        isMobile,
        selectedModel: null,
        onSelectModel: () => {},
        thinkingLevels: [],
        currentThinking: 'auto',
        onSelectThinking: () => {},
        isGenerating,
        chatRunning,
        onStop,
        onSend: () => {},
        sendDisabled: false,
        showModel: false,
        showThinking: false,
        showAccess: true,
        modes,
        onOpenGoal: () => {},
      }),
      container,
    );
  });
  return container;
}

describe('composer toolbar Pause/Resume', () => {
  test('offers Pause beside Stop while a run is in flight and pauses on click', async () => {
    const toggles: boolean[] = [];
    const el = await mount({
      isGenerating: false,
      chatRunning: true,
      paused: false,
      onTogglePause: () => toggles.push(true),
    });
    const button = el.querySelector(PAUSE) as HTMLButtonElement;
    expect(button).not.toBeNull();
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(el.querySelector(STOPS)).not.toBeNull();
    act(() => button.click());
    expect(toggles).toEqual([true]);
  });

  test('swaps to Resume while the gate holds, even on an idle paused session', async () => {
    const el = await mount({ isGenerating: false, chatRunning: false, paused: true, onTogglePause: () => {} });
    const button = el.querySelector(RESUME) as HTMLButtonElement;
    expect(button).not.toBeNull();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector(PAUSE)).toBeNull();
    expect(el.querySelector(STOPS)).toBeNull();
  });

  test('offers no pause control when the build does not report the gate', async () => {
    const el = await mount({ isGenerating: true, onStop: () => {} });
    expect(el.querySelector(PAUSE)).toBeNull();
    expect(el.querySelector(RESUME)).toBeNull();
  });

  test('sits left of Stop on the phone and keeps Stop in the corner', async () => {
    const el = await mount({
      isGenerating: false,
      chatRunning: true,
      isMobile: true,
      onStop: () => {},
      paused: false,
      onTogglePause: () => {},
    });
    const stop = el.querySelector(STOPS) as HTMLButtonElement;
    const button = el.querySelector(PAUSE) as HTMLButtonElement;
    expect(button.parentElement).toBe(stop.parentElement);
    expect(stop.parentElement?.lastElementChild).toBe(stop);
  });
});
