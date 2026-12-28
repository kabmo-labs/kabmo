/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What omp's TOOL-APPROVAL gate looks like on screen.
 *
 * The gate is a `select` frame whose title is omp's whole prompt,
 * newline-separated. Two things about that shape are load-bearing and each
 * was measured against omp 18.13.1:
 *
 *  - The title is a ONE-LINE field, and the header rendered it with
 *    `truncate`, so the reason and the path were clipped out of the only
 *    element that could show them. The gate read "Allow tool: read" over a
 *    command the user never saw — and "Approve" without the thing being
 *    approved is not a decision.
 *  - omp's answer parser reads any answer that is not one of its choice
 *    labels as a DENY (measured: "Approve" allows, "yes please" denies), so
 *    the free-text "Other" field the `ask` question needs is, on a gate, a
 *    way to refuse the call by typing near-miss text.
 *
 * The frames below are omp's own, verbatim.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ExtensionDialog } from '@/client/components/workspace/chat-timeline/tool-renderers/extension-dialog';
import type { ExtensionUiDialogRequest } from '@kabmo-labs/kabmo-chat/contracts/agent';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

/** omp's gate for a restricted-folder read. */
const RESTRICTED_READ: ExtensionUiDialogRequest = {
  type: 'extension_ui_request',
  id: 'g1',
  method: 'select',
  title: [
    'Allow tool: read',
    'Reason: Restricted folder: /tmp/livetest/secret',
    'Path: /tmp/livetest/secret/creds.txt',
  ].join('\n'),
  options: ['Approve', 'Deny'],
};

/** omp's gate for a bash call under `always-ask`. */
const BASH_GATE: ExtensionUiDialogRequest = {
  type: 'extension_ui_request',
  id: 'g2',
  method: 'select',
  title: ['Allow tool: bash', 'Command: ls -la /tmp/livetest'].join('\n'),
  options: ['Approve', 'Deny'],
};

/** An `ask` question's own dialog — the shape the free-text field serves. */
const QUESTION: ExtensionUiDialogRequest = {
  type: 'extension_ui_request',
  id: 'q1',
  method: 'select',
  title: 'Which language?',
  options: ['Python', 'Other (type your own)'],
};

/** omp 19.5.1's own marker: a permission request is a gate even when its
 *  prompt is not "Allow tool: …". */
const MARKED_GATE: ExtensionUiDialogRequest = {
  type: 'extension_ui_request',
  id: 'g3',
  method: 'select',
  title: 'Grant write access to src/',
  options: ['Approve', 'Deny', 'Other (type your own)'],
  approval: true,
};

let container: HTMLElement;

beforeEach(() => {
  installDomGlobals(new Window());
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
});

afterAll(() => restoreDomGlobals());

/** Mount the dialog and return the text it draws. */
function draw(request: ExtensionUiDialogRequest): string {
  render(h(ExtensionDialog, { request, onRespond: () => {} }), container);
  return container.textContent ?? '';
}

describe('omp\'s tool-approval gate', () => {
  test('the reason and the path it approves are both on screen', () => {
    const text = draw(RESTRICTED_READ);

    expect(text).toContain('Restricted folder: /tmp/livetest/secret');
    expect(text).toContain('/tmp/livetest/secret/creds.txt');
    // The header names the TOOL, not the whole prompt.
    expect(text).toContain('Allow read');
  });

  test('the command it approves is on screen', () => {
    const text = draw(BASH_GATE);
    expect(text).toContain('ls -la /tmp/livetest');
    expect(text).toContain('Allow bash');
  });

  test('the free-text field is not offered on a gate', () => {
    // omp reads any non-label answer as a DENY, so a free-text field here can
    // only refuse the call.
    const text = draw(RESTRICTED_READ);
    expect(text).not.toContain('type your own answer');
    expect(container.querySelector('input[type="text"]')).toBeNull();
  });

  test('an ask question still offers its free-text field', () => {
    // The gate's rule must not take the question's field away: a question's
    // option list ends in "Other (type your own)" and needs the escape hatch.
    const text = draw(QUESTION);
    expect(text).toContain('type your own answer');
  });

  test("19.5.1's `approval` flag hides the free-text field without the title shape", () => {
    // The flag is omp's own word that this is a permission request, so the
    // dialog treats it as a gate even though its prompt is not "Allow tool: …"
    // — a typed answer would still be read as a deny.
    const text = draw(MARKED_GATE);
    expect(text).not.toContain('type your own answer');
  });
});

describe('approve all for this session', () => {
  test('a gate offers it and sends the session-wide decision', async () => {
    const sent: unknown[] = [];
    await act(async () => {
      render(h(ExtensionDialog, { request: BASH_GATE, onRespond: (_request, response) => sent.push(response) }), container);
    });
    const button = [...container.querySelectorAll('button')]
      .find((candidate) => candidate.textContent?.includes('Approve all for this session'));
    expect(button).toBeDefined();
    await act(async () => {
      button!.click();
    });
    expect(sent).toEqual([{ approveAll: true }]);
  });

  test('a plan approval shows the plan and never offers approve-all', async () => {
    const sent: unknown[] = [];
    const plan: ExtensionUiDialogRequest = {
      type: 'extension_ui_request',
      id: 'plan-1',
      method: 'select',
      approval: true,
      planFilePath: '/tmp/refactor-plan.md',
      title: 'Approve plan "Refactor" and start implementation?\n\nPreview line',
      options: ['Approve and execute', 'Refine plan'],
    };
    await act(async () => {
      render(h(ExtensionDialog, { request: plan, onRespond: (_request, response) => sent.push(response) }), container);
    });
    expect(container.textContent).toContain('Plan approval');
    expect(container.textContent).toContain('/tmp/refactor-plan.md');
    expect(container.textContent).toContain('Preview line');
    expect(container.textContent).not.toContain('Approve all for this session');
    expect(container.querySelector('input[type="text"]')).toBeNull();
    const submit = [...container.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Select Option'));
    expect(submit).toBeDefined();
    await act(async () => {
      submit!.click();
    });
    expect(sent).toEqual([{ value: 'Approve and execute' }]);
  });

  test('an ask question does not offer it', () => {
    draw(QUESTION);
    expect(container.textContent).not.toContain('Approve all for this session');
  });

  test('an ACP permission confirm offers it beside the agent\'s own choices', async () => {
    const sent: unknown[] = [];
    const acp: ExtensionUiDialogRequest = {
      type: 'extension_ui_request',
      id: 'acp-1',
      method: 'confirm',
      title: 'Run build',
      message: 'Run the build?',
      options: ['Allow once', 'Always allow', 'Reject'],
      optionIds: ['once', 'always', 'reject'],
      approval: true,
    };
    await act(async () => {
      render(h(ExtensionDialog, { request: acp, onRespond: (_request, response) => sent.push(response) }), container);
    });
    const button = [...container.querySelectorAll('button')]
      .find((candidate) => candidate.textContent?.includes('Approve all for this session'));
    expect(button).toBeDefined();
    await act(async () => {
      button!.click();
    });
    expect(sent).toEqual([{ approveAll: true }]);
  });
});

describe('the gate\'s answer', () => {
  test('a typed answer cannot answer a gate — it is always a deny', async () => {
    const sent: unknown[] = [];
    await act(async () => {
      render(
        h(ExtensionDialog, {
          request: RESTRICTED_READ,
          onRespond: (_request, response) => sent.push(response),
        }),
        container,
      );
    });

    // omp reads any non-label answer as a deny, so the dialog must not even
    // offer a free-text field on a gate.
    expect(container.querySelector('input[type="text"]')).toBeNull();

    // The chosen option is what answers, verbatim — a label omp recognises.
    const submit = [...container.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Select Option'));
    expect(submit).toBeDefined();
    await act(async () => {
      submit!.click();
    });
    expect(sent).toEqual([{ value: 'Approve' }]);
  });
});

/**
 * omp 18.14.0 added `secret` to an `input` dialog (`ctx.ui.input({ secret:
 * true })`) and forwards it on the frame. A client that ignores it draws the
 * password in clear text on screen.
 *
 * The frame shape is upstream's: `InputUiRequest` gained `"secret": boolean`,
 * validated as an optional member — measured against 18.14.0's
 * `rpc-wire.schema.json`, where it is the only change to that definition.
 */
describe('a secret input dialog', () => {
  const SECRET_INPUT: ExtensionUiDialogRequest = {
    type: 'extension_ui_request',
    id: 'i1',
    method: 'input',
    title: 'Paste the API key',
    placeholder: 'sk-…',
    secret: true,
  };

  test('masks what the user types', () => {
    draw(SECRET_INPUT);
    const field = container.querySelector('input');
    expect(field?.getAttribute('type')).toBe('password');
  });

  test('a plain input stays readable', () => {
    draw({ ...SECRET_INPUT, id: 'i2', secret: undefined });
    expect(container.querySelector('input')?.getAttribute('type')).toBe('text');
  });
});

/**
 * omp 19.8.12 asks once per session before running tool calls a model wrote as
 * plain text. Over RPC that is a `select` whose TITLE is the whole prompt —
 * question, the model and its attempted calls, and the risk paragraph — so
 * without a body the user saw only a one-line header and could not read what
 * the model tried to do. That is the shape omp sends, verbatim.
 */
describe('omp 19.8.12 text-tool-call consent', () => {
  const TITLE = [
    'Dangerously enable in-band text tool calls?',
    '',
    'kenari-jatis/deepseek-v4.1-flash tried to run this tool call by writing plain text. Nothing ran.',
    '  bash',
    '    command: rm -rf /tmp/x',
    '',
    'Anything the model reads (a file, a web page, an image) can get it to write out a tool call, and omp cannot tell that from a call it meant to make. If enabled, such calls from this model run like any other, under your approval mode, in this and every later session.',
  ].join('\n');
  const CONSENT: ExtensionUiDialogRequest = {
    type: 'extension_ui_request',
    id: 'c1',
    method: 'select',
    title: TITLE,
    options: ['Keep off (recommended)', 'Dangerously enable for this model (saved)'],
    optionDetails: [
      { description: 'Refuse such calls; do not ask again this session.' },
      { description: 'Saved for every session; undo with /text-tools off.' },
    ],
  };

  test('shows what the model tried to do and the risk, not only the first line', () => {
    const text = draw(CONSENT);
    expect(text).toContain('Enable text tool calls?');
    expect(text).toContain('deepseek-v4.1-flash tried to run this tool call by writing plain text');
    expect(text).toContain('command: rm -rf /tmp/x');
    expect(text).toContain('Anything the model reads');
  });

  test('offers no free-text answer and no approve-all shortcut', () => {
    draw(CONSENT);
    expect(container.querySelector('input[type="text"]')).toBeNull();
    expect(container.textContent).not.toContain('Approve all for this session');
  });

  test('the enable choice is what answers, verbatim', async () => {
    const sent: unknown[] = [];
    await act(async () => {
      render(h(ExtensionDialog, { request: CONSENT, onRespond: (_request, response) => sent.push(response) }), container);
    });
    const choice = [...container.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Dangerously enable for this model (saved)'));
    expect(choice).toBeDefined();
    await act(async () => {
      choice!.click();
    });
    const submit = [...container.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Select Option'));
    expect(submit).toBeDefined();
    await act(async () => {
      submit!.click();
    });
    expect(sent).toEqual([{ value: 'Dangerously enable for this model (saved)' }]);
  });
});
