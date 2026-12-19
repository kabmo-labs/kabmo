/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The ask/approval routing split, and the one thing it must never do: paint a
 * dialog as a modal and then take it back.
 *
 * On session open the pending dialogs are replayed from the agent-state probe
 * (which answers out of the wrapper's local flags) long before the session
 * JSONL lands, so every replayed frame looks unowned while `messages` is still
 * empty — while the ask card that owns it is one fetch away. Deciding "no card
 * owns this" during that window flashed the ask modal on every switch to a
 * session parked on a question. These pin the hold, and that it never turns
 * into a silently dropped question.
 */

import { describe, expect, test } from 'bun:test';

import type { ChatMessageData } from '@/shared/types';
import type { ExtensionUiDialogRequest } from '@kabmo-labs/kabmo-chat/contracts/agent';
import { splitAskFrames } from '@/client/hooks/chat/timeline/ask-frames';

/** An assistant turn whose `ask` tool call asked `questions`, as the JSONL and
 *  the live stream both deliver it. */
function askHistory(questions: string[]): ChatMessageData[] {
  return [
    {
      id: 'msg-ask',
      role: 'ai',
      content: '',
      toolCalls: [
        {
          id: 'call_ask',
          type: 'ask',
          name: 'ask',
          title: 'ask',
          input: { questions: questions.map((question) => ({ question, options: [{ label: 'A' }, { label: 'B' }] })) },
        },
      ],
    },
  ];
}

function selectFrame(id: string, title: string): ExtensionUiDialogRequest {
  return { type: 'extension_ui_request', id, method: 'select', title, options: ['A (Recommended)', 'B', 'Other (type your own)'] };
}

/**
 * omp's TOOL-APPROVAL gate, exactly as it arrives over RPC: a `select` whose
 * title is omp's whole prompt and whose choices are "Approve" / "Deny"
 * (measured against 18.13.1).
 */
function approvalGateFrame(id: string, title: string): ExtensionUiDialogRequest {
  return { type: 'extension_ui_request', id, method: 'select', title, options: ['Approve', 'Deny'] };
}

function confirmFrame(id: string, title: string): ExtensionUiDialogRequest {
  return { type: 'extension_ui_request', id, method: 'confirm', title };
}

describe('splitAskFrames', () => {
  test('a question dialog is claimed by the ask card, not handed to the modal', () => {
    const frame = selectFrame('f1', 'Which language?');
    const split = splitAskFrames(askHistory(['Which language?']), [frame], true);

    expect(split.framesByTool.get('call_ask')?.[0]?.map((held) => held.id)).toEqual(['f1']);
    expect(split.modalRequest).toBeNull();
  });

  test('the modal is held while the session history is still loading', () => {
    const question = selectFrame('f1', 'Which language?');
    const gate = confirmFrame('g1', 'Run bash?');

    // The regression: the frame has been replayed, its tool call has not.
    expect(splitAskFrames([], [question], false)).toEqual({ framesByTool: new Map(), looseByTool: new Map(), orphanAsks: [], formByTool: new Map(), modalRequest: null });
    // The hold is uniform — a gate cannot be told from an ask before history
    // either, and it is re-decided the moment the history settles.
    expect(splitAskFrames([], [gate], false).modalRequest).toBeNull();
  });

  test('once the history has settled an unclaimed dialog stays answerable', () => {
    const frame = selectFrame('f1', 'Which language?');
    expect(splitAskFrames([], [frame], true).modalRequest).toBe(frame);
  });

  test('an approval gate keeps the modal beside a claimed question', () => {
    const question = selectFrame('f1', 'Which language?');
    const gate = confirmFrame('g1', 'Run bash?');
    const split = splitAskFrames(askHistory(['Which language?']), [question, gate], true);

    expect(split.framesByTool.get('call_ask')?.[0]?.map((held) => held.id)).toEqual(['f1']);
    expect(split.modalRequest).toBe(gate);
  });

  test('a dead ask cannot claim the dialog of the retry that reused its question', () => {
    // The reported shape: omp rejects the first `ask` (a missing question id),
    // the model re-asks the SAME question, and the live dialog used to be
    // claimed by the dead call — whose card renders no control because it is
    // settled. The retry then read "Waiting for the previous answer…" over a
    // frame nothing could answer, and the agent stayed blocked.
    const [dead] = askHistory(['Which language?']);
    dead.toolCalls![0].id = 'call_dead';
    dead.toolCalls![0].status = 'error';
    dead.toolCalls![0].output = 'Validation failed for tool "ask": questions/0/id must be a string';
    const [live] = askHistory(['Which language?']);
    live.toolCalls![0].id = 'call_live';

    const frame = selectFrame('f1', 'Which language?');
    const split = splitAskFrames([dead, live], [frame], true);

    expect(split.framesByTool.get('call_dead')).toBeUndefined();
    expect(split.framesByTool.get('call_live')?.[0]?.map((held) => held.id)).toEqual(['f1']);
    expect(split.modalRequest).toBeNull();
  });

  test('a still-blocking call read back from the JSONL keeps its dialog', () => {
    // A reloaded session reports the parked call as `success` (omp writes no
    // result until the question is answered), so it must stay a candidate.
    const [reloaded] = askHistory(['Which language?']);
    reloaded.toolCalls![0].status = 'success';

    const frame = selectFrame('f1', 'Which language?');
    const split = splitAskFrames([reloaded], [frame], true);

    expect(split.framesByTool.get('call_ask')?.[0]?.map((held) => held.id)).toEqual(['f1']);
  });

  test('a frame naming an answered ask is drawn inline, never as a modal', () => {
    const [answered] = askHistory(['Which language?']);
    answered.toolCalls![0].details = { selectedOptions: ['Python'] };

    const frame = selectFrame('f1', 'Which language?');
    const split = splitAskFrames([answered], [frame], true);

    expect(split.framesByTool.get('call_ask')).toBeUndefined();
    // The ask worked; its dialog is a stray ask dialog, and the modal has no
    // ask body. It belongs on the timeline where its call lives.
    expect(split.orphanAsks).toEqual([frame]);
    expect(split.modalRequest).toBeNull();
  });

  test('a frame matching a failed ask stays inline even when another call is truncated', () => {
    // The safety net the module note describes: no card can render it, so it
    // stays answerable on the timeline instead of becoming a modal the ask
    // body cannot fill.
    const [dead] = askHistory(['Which language?']);
    dead.toolCalls![0].id = 'call_dead';
    dead.toolCalls![0].status = 'error';
    const truncated: ChatMessageData = {
      id: 'msg-trunc',
      role: 'ai',
      content: '',
      toolCalls: [{ id: 'call_trunc', type: 'ask', name: 'ask', title: 'ask', status: 'running', input: { questions: 'truncated' } }],
    };

    const frame = selectFrame('f1', 'Which language?');
    const split = splitAskFrames([dead, truncated], [frame], true);

    expect(split.framesByTool.size).toBe(0);
    expect(split.orphanAsks).toEqual([frame]);
    expect(split.modalRequest).toBeNull();
  });

  test('an approval gate is not claimed by an open question\'s card', () => {
    // The gate arrives over RPC as a `select` whose title is omp's approval
    // prompt (measured against 18.13.1) — the same method as a question's own
    // dialog, and its title names no question, so the "last ask spoke"
    // fallback used to hand it to that ask's card. There it rendered as
    // "Approve"/"Deny" offered as the ANSWERS to "Which language?", and the
    // answer was posted to the ask instead of the call being approved.
    const question = selectFrame('f1', 'Which language?');
    const gate = approvalGateFrame('g1', 'Allow tool: read\nReason: Restricted folder: /tmp/secret\nPath: /tmp/secret/creds.txt');
    const split = splitAskFrames(askHistory(['Which language?']), [question, gate], true);

    const held = split.framesByTool.get('call_ask')?.[0]?.map((frame) => frame.id) ?? [];
    expect(held).toEqual(['f1']);
    expect(split.modalRequest).toBe(gate);
  });

  test('an approval gate beside no question at all keeps the modal', () => {
    const gate = approvalGateFrame('g1', 'Allow tool: bash\nCommand: ls -la /tmp');
    const split = splitAskFrames([], [gate], true);

    expect(split.framesByTool.size).toBe(0);
    expect(split.modalRequest).toBe(gate);
  });

  test('an RPC approval gate naming its tool call still keeps the modal', () => {
    // omp 19.7.1 adds `toolCallId`/`parentToolCallId` to the RPC approval
    // select. They name the gated call; they must not let an ask card — even
    // one whose call id matches — claim a permission dialog.
    const [history] = askHistory(['Which language?']);
    history.toolCalls![0].id = 'call-bash';
    const gate: ExtensionUiDialogRequest = {
      ...approvalGateFrame('g1', 'Allow tool: bash\nCommand: ls -la /tmp'),
      approval: true,
      toolCallId: 'call-bash',
      parentToolCallId: 'call-eval',
    };
    const split = splitAskFrames([history], [gate], true);

    expect(split.framesByTool.size).toBe(0);
    expect(split.modalRequest).toBe(gate);
  });

  test('a context-prefixed title is claimed by suffix, not sent to the modal', () => {
    // omp titles a per-field dialog with the text between the previous control
    // and this one, then the question. A context block made the title match
    // nothing, so the SECOND question of a two-question form opened as a modal.
    const [history] = askHistory(['Which language?', 'Normalise the text?']);
    history.toolCalls![0].input = {
      questions: [
        { id: 'lang', question: 'Which language?', options: [{ label: 'Python' }, { label: 'Go' }] },
        { id: 'norm', question: 'Normalise the text?', multi: true, options: [{ label: 'Fix typos' }] },
      ],
    };
    const second: ExtensionUiDialogRequest = {
      type: 'extension_ui_request',
      id: 'f2',
      method: 'select',
      title: 'Every entry will be written as pending.\n\nNormalise the text?',
      options: ['Fix typos', 'Done selecting'],
      selectionMarker: 'checkbox',
    };

    const split = splitAskFrames([history], [second], true);

    expect(split.framesByTool.get('call_ask')?.[1]?.map((held) => held.id)).toEqual(['f2']);
    expect(split.modalRequest).toBeNull();
  });

  test('a one-row question is claimed by its single option', () => {
    const [history] = askHistory(['Normalise the text?']);
    history.toolCalls![0].input = {
      questions: [{ id: 'norm', question: 'Normalise the text?', multi: true, options: [{ label: 'Fix typos' }] }],
    };
    const frame: ExtensionUiDialogRequest = {
      type: 'extension_ui_request',
      id: 'f1',
      method: 'select',
      title: 'This build derived a different question',
      options: ['Fix typos', 'Done selecting'],
      selectionMarker: 'checkbox',
    };

    const split = splitAskFrames([history], [frame], true);

    expect(split.framesByTool.get('call_ask')?.[0]?.map((held) => held.id)).toEqual(['f1']);
    expect(split.modalRequest).toBeNull();
  });

  test('a drifted field dialog is drawn on the card as a loose control', () => {
    // The last resort between "the title names the question" and "open a
    // modal": the only open ask owns a field dialog that still shares a content
    // word with one of its questions. It is answerable on the card even when no
    // single question can be named.
    const [history] = askHistory(['Which language?']);
    history.toolCalls![0].input = {
      questions: [{ id: 'lang', question: 'Which language?', kind: 'text', options: [] }],
    };
    const frame: ExtensionUiDialogRequest = {
      type: 'extension_ui_request',
      id: 'f1',
      method: 'input',
      title: 'Tell me: which concrete language, please',
    };

    const split = splitAskFrames([history], [frame], true);

    expect(split.looseByTool.get('call_ask')?.map((held) => held.id)).toEqual(['f1']);
    expect(split.modalRequest).toBeNull();
  });

  test('a select whose title matches no question is claimed by its option rows', () => {
    // The parser-drift safety net: the two derivations of a form's question text
    // can disagree on a shape neither was written for, and the title is the only
    // key that drifts. The offered rows are the same list either way.
    const frame: ExtensionUiDialogRequest = {
      type: 'extension_ui_request',
      id: 'f1',
      method: 'select',
      title: 'Which language? And more',
      options: ['A', 'B', 'Other (type your own)'],
    };

    const split = splitAskFrames(askHistory(['Which language?']), [frame], true);

    expect(split.framesByTool.get('call_ask')?.[0]?.map((held) => held.id)).toEqual(['f1']);
    expect(split.modalRequest).toBeNull();
  });

  test('an approval gate is never claimed by an ask, even when its rows match', () => {
    // The gate check runs before the row match: a gate whose choices happen to
    // equal a question's options must still reach the modal, or "Approve" would
    // be posted as that question's answer.
    const [history] = askHistory(['Which language?']);
    history.toolCalls![0].input = {
      questions: [{ question: 'Which language?', options: [{ label: 'Approve' }, { label: 'Deny' }] }],
    };
    const gate: ExtensionUiDialogRequest = {
      type: 'extension_ui_request',
      id: 'g1',
      method: 'select',
      title: 'Allow tool: read\nReason: Restricted folder: /tmp/secret',
      options: ['Approve', 'Deny'],
    };
    const split = splitAskFrames([history], [gate], true);

    expect(split.framesByTool.size).toBe(0);
    expect(split.modalRequest).toBe(gate);
  });

  test('a plan approval is never claimed by an ask, even when its rows match', () => {
    const [history] = askHistory(['Which language?']);
    history.toolCalls![0].input = {
      questions: [{ question: 'Which language?', options: [{ label: 'Approve and execute' }, { label: 'Refine plan' }] }],
    };
    const plan: ExtensionUiDialogRequest = {
      type: 'extension_ui_request',
      id: 'plan-1',
      method: 'select',
      approval: true,
      planFilePath: '/tmp/refactor-plan.md',
      title: 'Approve plan "Refactor" and start implementation?',
      options: ['Approve and execute', 'Refine plan'],
    };
    const split = splitAskFrames([history], [plan], true);

    expect(split.framesByTool.size).toBe(0);
    expect(split.modalRequest).toBe(plan);
  });

  test('a picker with unrelated rows keeps the modal', () => {
    const picker: ExtensionUiDialogRequest = {
      type: 'extension_ui_request',
      id: 'p1',
      method: 'select',
      title: 'Choose a branch',
      options: ['main', 'release/1.0'],
    };

    const split = splitAskFrames(askHistory(['Which language?']), [picker], true);

    expect(split.framesByTool.size).toBe(0);
    expect(split.modalRequest).toBe(picker);
  });
});
