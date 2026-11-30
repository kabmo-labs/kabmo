/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The elicitation server path: park the request, answer it once, cancel it.
 * The answer is the JSON-RPC result the agent is blocked on, not a prompt.
 */

import { describe, expect, test } from 'bun:test';
import { PendingElicitations } from '@kabmo-labs/kabmo-acp/client/elicitations';
import {
  answerAcpElicitation,
  answerElicitationRequest,
  cancelAcpElicitation,
} from './session-elicitations';

const SCHEMA = {
  type: 'object',
  properties: {
    strategy: { type: 'string', title: 'Strategy', enum: ['conservative', 'balanced'] },
  },
};

function host(): {
  sessionId: string;
  elicitations: PendingElicitations;
  events: Record<string, unknown>[];
  emit: (event: Record<string, unknown>) => void;
} {
  const events: Record<string, unknown>[] = [];
  return {
    sessionId: 's1',
    elicitations: new PendingElicitations(),
    events,
    emit: (event) => { events.push(event); },
  };
}

function responder(): { results: unknown[]; respond: (id: string | number, result: unknown) => void } {
  const results: unknown[] = [];
  return { results, respond: (_id, result) => { results.push(result); } };
}

describe('answerElicitationRequest', () => {
  test('parks a form and emits the ask card frame', () => {
    const request = host();
    const answer = answerElicitationRequest(request, 9, {
      sessionId: 's1',
      toolCallId: 'call-1',
      mode: 'form',
      message: 'Pick one',
      requestedSchema: SCHEMA,
    });
    expect(answer).toEqual({ answered: false, deferred: true });
    expect(request.events[0]).toMatchObject({
      type: 'extension_ui_request',
      id: '9',
      method: 'ask',
      title: 'Pick one',
      toolCallId: 'call-1',
    });
  });

  test('accepts Claude’s question_0 / _custom schema', () => {
    const request = host();
    const answer = answerElicitationRequest(request, 14, {
      sessionId: 's1',
      toolCallId: 'call-claude',
      mode: 'form',
      message: 'Which color should I use?',
      requestedSchema: {
        type: 'object',
        properties: {
          question_0: {
            type: 'string',
            title: 'Color',
            oneOf: [{ const: 'Red', title: 'Red' }, { const: 'Blue', title: 'Blue' }],
          },
          question_0_custom: { type: 'string', title: 'Other' },
        },
      },
    });
    expect(answer).toEqual({ answered: false, deferred: true });
    expect(request.events[0]).toMatchObject({ method: 'ask', toolCallId: 'call-claude' });
    const out = responder();
    expect(answerAcpElicitation(request.elicitations, out, '14', {
      answers: [{ id: 'question_0', selectedOptions: ['Red'] }],
    })).toBe(true);
    expect(out.results).toEqual([{ action: 'accept', content: { question_0: 'Red' } }]);
  });

  test('refuses URL mode, which this client does not advertise', () => {
    const request = host();
    const answer = answerElicitationRequest(request, 10, {
      sessionId: 's1',
      mode: 'url',
      message: 'Open this',
      url: 'https://example.com',
    });
    expect(answer).toMatchObject({ answered: false, code: -32602 });
    expect(request.events).toEqual([]);
  });
});

describe('answerAcpElicitation', () => {
  test('accepts the card answers as the schema content', () => {
    const request = host();
    answerElicitationRequest(request, 11, {
      sessionId: 's1',
      mode: 'form',
      message: 'Pick one',
      requestedSchema: SCHEMA,
    });
    const out = responder();
    expect(answerAcpElicitation(request.elicitations, out, '11', {
      answers: [{ id: 'strategy', selectedOptions: ['balanced'] }],
    })).toBe(true);
    expect(out.results).toEqual([{ action: 'accept', content: { strategy: 'balanced' } }]);
  });

  test('a dismissed card cancels instead of accepting an empty answer', () => {
    const request = host();
    answerElicitationRequest(request, 12, {
      sessionId: 's1',
      mode: 'form',
      message: 'Pick one',
      requestedSchema: SCHEMA,
    });
    const out = responder();
    expect(answerAcpElicitation(request.elicitations, out, '12', { cancelled: true })).toBe(true);
    expect(out.results).toEqual([{ action: 'cancel' }]);
  });

  test('an unknown id falls through to the approval queue', () => {
    const out = responder();
    expect(answerAcpElicitation(new PendingElicitations(), out, '99', { cancelled: true })).toBe(false);
    expect(out.results).toEqual([]);
  });

  test('a withdrawn request is cancelled once', () => {
    const request = host();
    answerElicitationRequest(request, 13, {
      sessionId: 's1',
      mode: 'form',
      message: 'Pick one',
      requestedSchema: SCHEMA,
    });
    const out = responder();
    expect(cancelAcpElicitation(request.elicitations, out, '13')).toBe(true);
    expect(cancelAcpElicitation(request.elicitations, out, '13')).toBe(false);
    expect(out.results).toEqual([{ action: 'cancel' }]);
  });
});
