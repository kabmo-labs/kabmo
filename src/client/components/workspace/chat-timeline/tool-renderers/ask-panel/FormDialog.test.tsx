/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The `method:"form"` card, mounted.
 *
 * omp 19.1.0 sends the `ask` tool's whole HTML form as ONE frame and refuses a
 * reply that does not match the form it parsed; 19.2.0 stopped enforcing the
 * field rules (`required`, `pattern`, `min`/`max`) and sends a partly answered
 * form. A unit test on the payload builder cannot show that the CARD sends
 * that payload, and the reported failure mode was invisible to a type check:
 * nothing rendered at all. So this mounts `AskPanel` over a live form frame and
 * asserts what the wire receives.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { useMemo } from 'preact/hooks';
import { AskPanel } from '@/client/components/workspace/chat-timeline/tool-renderers/ask-panel';
import { AskFramesContext, type AskFramesHandle } from '@/client/hooks/chat/timeline/ask-frames-context';
import { resetListSlots } from '@/client/lib/plugins/list-slots';
import type { ToolCallData } from '@/shared/types';
import type { ExtensionUiDialogRequest } from '@kabmo-labs/kabmo-chat/contracts/agent';
import type { ExtensionDialogResponse } from '@/client/components/workspace/chat-timeline/tool-renderers/extension-dialog/Lazy';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const HTML = `<form>
  <fieldset>
    <legend>Flavour</legend>
    <label><input type="radio" name="flavour" value="yes" checked> Yes</label>
    <label><input type="radio" name="flavour" value="no"> No</label>
  </fieldset>
  <label>Serving <input type="number" name="serving" value="1" required></label>
</form>`;

const TOOL: ToolCallData = {
  id: 'call-form', type: 'other', title: 'ask', name: 'ask', status: 'running', input: { html: HTML },
};

const FRAME: ExtensionUiDialogRequest = {
  type: 'extension_ui_request', id: 'form-1', method: 'form', html: HTML,
};

let container: HTMLElement;

beforeEach(() => {
  resetListSlots();
  installDomGlobals(new Window());
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  resetListSlots();
  restoreDomGlobals();
});

afterAll(() => restoreDomGlobals());

function buttonStarting(prefix: string): HTMLElement {
  const found = [...container.querySelectorAll('button')].find((node) => node.textContent?.trim().startsWith(prefix));
  if (!found) throw new Error(`no button starting with "${prefix}" in ${container.innerHTML}`);
  return found as HTMLElement;
}

function Harness({ onSent }: { onSent: (frame: ExtensionUiDialogRequest, response: ExtensionDialogResponse) => void }) {
  const handle = useMemo<AskFramesHandle>(() => ({
    framesByTool: new Map(),
    looseByTool: new Map(),
    orphanAsks: [],
    formByTool: new Map([[TOOL.id, FRAME]]),
    respond: onSent,
  }), [onSent]);
  return h(AskFramesContext.Provider, { value: handle }, h(AskPanel, { tool: TOOL }));
}

describe('the whole-form dialog', () => {
  test('draws every control at once and submits without a required gate', () => {
    act(() => {
      render(h(Harness, { onSent: () => {} }), container);
    });

    expect(container.textContent).toContain('Flavour');
    expect(container.textContent).toContain('Serving');
    // A form frame is never modal material: the modal has no form body.
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    // The checked radio seeds the payload, so the form is submittable at once;
    // the empty `required` number field is a hint, not a gate (omp 19.2.0 sends
    // partially answered forms).
    expect(buttonStarting('Submit answers').hasAttribute('disabled')).toBe(false);
    act(() => buttonStarting('No').click());
    expect(buttonStarting('Submit answers').hasAttribute('disabled')).toBe(false);

    const serving = container.querySelector('textarea') as HTMLTextAreaElement | null;
    expect(serving).not.toBeNull();
    act(() => {
      serving!.value = '3';
      serving!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(buttonStarting('Submit answers').hasAttribute('disabled')).toBe(false);
  });

  test('one submit sends ONE { data } reply keyed by control name', () => {
    const sent: { id: string; response: ExtensionDialogResponse }[] = [];
    act(() => {
      render(h(Harness, { onSent: (frame, response) => sent.push({ id: frame.id, response }) }), container);
    });

    act(() => buttonStarting('No').click());
    const serving = container.querySelector('textarea') as HTMLTextAreaElement;
    act(() => {
      serving.value = '3';
      serving.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => buttonStarting('Submit answers').click());

    // omp compares against the form's own `value` attributes, never the labels,
    // and a number/range control submits a string it converts itself.
    expect(sent).toEqual([{ id: 'form-1', response: { data: { flavour: 'no', serving: '3' } } }]);
    // The card keeps saying what it sent while omp runs the turn.
    expect(container.textContent).toContain('Answers sent');
  });

  test('a booldeck draws as a swipe deck in the timeline, not a modal', () => {
    const deckHtml = `<form><booldeck><card name="a">Refactor auth?</card><card name="b">Lower TTL?</card></booldeck></form>`;
    const deckTool: ToolCallData = { id: 'call-deck', type: 'other', title: 'ask', name: 'ask', status: 'running', input: { html: deckHtml } };
    const deckFrame: ExtensionUiDialogRequest = { type: 'extension_ui_request', id: 'form-deck', method: 'form', html: deckHtml };
    const sent: { id: string; response: ExtensionDialogResponse }[] = [];
    function DeckHarness() {
      const handle = useMemo<AskFramesHandle>(() => ({
        framesByTool: new Map(),
        looseByTool: new Map(),
        orphanAsks: [],
        formByTool: new Map([[deckTool.id, deckFrame]]),
        respond: (frame: ExtensionUiDialogRequest, response: ExtensionDialogResponse) => sent.push({ id: frame.id, response }),
      }), []);
      return h(AskFramesContext.Provider, { value: handle }, h(AskPanel, { tool: deckTool }));
    }
    act(() => {
      render(h(DeckHarness, {}), container);
    });

    expect(container.textContent).toContain('Refactor auth?');
    expect(container.textContent).toContain('Lower TTL?');
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('[aria-label="Swipe deck"]')).not.toBeNull();
    // omp's three verdicts are the buttons: ♥ yes, ✕ no, ↑ skip.
    // omp's three verdicts are the buttons: ♥ yes, ✕ no, ↑ skip. They are
    // reached by aria label because the glyph prefixes the visible label.
    const verdict = (label: string, question: string) => {
      const found = [...container.querySelectorAll('button')].find(
        (node) => node.getAttribute('aria-label') === `${label} — ${question}`,
      );
      if (!found) throw new Error(`no verdict button "${label}" in ${container.innerHTML}`);
      return found as HTMLElement;
    };
    act(() => verdict('Yes', 'Refactor auth?').click());
    act(() => verdict('No', 'Lower TTL?').click());
    act(() => buttonStarting('Submit answers').click());
    expect(sent).toEqual([{ id: 'form-deck', response: { data: { a: true, b: false } } }]);
    expect(container.textContent).toContain('That’s every card');
  });
});
