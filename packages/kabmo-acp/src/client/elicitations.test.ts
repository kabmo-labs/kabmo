/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The JSON Schema translation, pinned against the shapes ACP form elicitation
 * allows: a single-select, a multi-select, a boolean, free text and a number.
 * The round trip is the contract — a label the card draws must map back to the
 * value the agent's schema named, or opencode receives an answer it cannot use.
 */

import { describe, expect, test } from 'bun:test';
import {
  PendingElicitations,
  elicitationContent,
  elicitationQuestions,
} from './elicitations';

const SCHEMA = {
  type: 'object',
  properties: {
    strategy: {
      type: 'string',
      title: 'Strategy',
      description: 'How should the refactor proceed?',
      enum: ['conservative', 'balanced', 'aggressive'],
      default: 'balanced',
    },
    files: {
      type: 'array',
      title: 'Files',
      items: {
        anyOf: [
          { const: 'src/a.ts', title: 'A' },
          { const: 'src/b.ts', title: 'B' },
        ],
      },
    },
    confirm: { type: 'boolean', title: 'Confirm' },
    note: { type: 'string', title: 'Note', default: 'none' },
    retries: { type: 'integer', title: 'Retries', minimum: 0, maximum: 5 },
  },
  required: ['strategy'],
};

describe('elicitationQuestions', () => {
  test('maps every property to the card question it can draw', () => {
    const questions = elicitationQuestions(SCHEMA);
    expect(questions.map((question) => question.id)).toEqual([
      'strategy', 'files', 'confirm', 'note', 'retries',
    ]);
    expect(questions[0]).toMatchObject({
      header: 'Strategy',
      question: 'How should the refactor proceed?',
      options: [{ label: 'conservative' }, { label: 'balanced' }, { label: 'aggressive' }],
      recommended: 1,
    });
    expect(questions[1].multi).toBe(true);
    expect(questions[1].options.map((option) => option.label)).toEqual(['A', 'B']);
    expect(questions[2].options.map((option) => option.label)).toEqual(['Yes', 'No']);
    expect(questions[3].options).toEqual([]);
  });
});

test('maps opencode’s question schema, including its paired custom field', () => {
  // Measured on `opencode acp` 2.2.5: a question becomes `q0` (oneOf consts)
  // plus `q0_custom` (free text). Both are answers to ONE question; the card
  // draws the choice and the text field, and content carries whichever was
  // used.
  const schema = {
    type: 'object',
    properties: {
      q0: {
        type: 'string',
        title: 'Color choice',
        description: 'Which color should I use?',
        oneOf: [
          { const: 'Red', title: 'Red', description: 'Use the color red' },
          { const: 'Blue', title: 'Blue', description: 'Use the color blue' },
        ],
      },
      q0_custom: { type: 'string', title: 'Color choice (other)', description: 'Type your own answer' },
    },
    required: [],
  };
  const questions = elicitationQuestions(schema);
  expect(questions[0]).toMatchObject({
    id: 'q0',
    header: 'Color choice',
    question: 'Which color should I use?',
    options: [
      { label: 'Red', description: 'Use the color red' },
      { label: 'Blue', description: 'Use the color blue' },
    ],
  });
  // The paired `_custom` field is the main question's text input, not a second
  // card: opencode rejects a typed value under `q0` as an option it does not offer.
  expect(questions).toHaveLength(1);
  expect(elicitationContent(schema, [
    { id: 'q0', selectedOptions: ['Red'] },
    { id: 'q0_custom', selectedOptions: [], customInput: '' },
  ])).toEqual({ q0: 'Red' });
  expect(elicitationContent(schema, [
    { id: 'q0', selectedOptions: [], customInput: 'Green' },
  ])).toEqual({ q0_custom: 'Green' });
});

test('maps antigravity’s `_other` companion into the same question', () => {
  const schema = {
    type: 'object',
    properties: {
      q1: {
        type: 'string',
        title: 'Which color should I use?',
        oneOf: [{ const: '1', title: 'Red' }, { const: '2', title: 'Blue' }],
      },
      q1_other: {
        type: 'string',
        title: 'Other',
        description: 'Optional free-form answer to: Which color should I use?',
      },
    },
  };
  const questions = elicitationQuestions(schema);
  expect(questions).toHaveLength(1);
  expect(questions[0].options.map((option) => option.label)).toEqual(['Red', 'Blue']);
  expect(elicitationContent(schema, [
    { id: 'q1', selectedOptions: ['Red'] },
  ])).toEqual({ q1: '1' });
  expect(elicitationContent(schema, [
    { id: 'q1', selectedOptions: [], customInput: 'Green' },
  ])).toEqual({ q1_other: 'Green' });
});

test('maps codex’s `_note` companion into the same question', () => {
  const schema = {
    type: 'object',
    properties: {
      question_0: {
        type: 'string',
        title: 'Which color should I use?',
        oneOf: [{ const: 'Red', title: 'Red' }, { const: 'Blue', title: 'Blue' }],
      },
      question_0_note: { type: 'string', title: 'Additional answer or note' },
    },
  };
  const questions = elicitationQuestions(schema);
  expect(questions).toHaveLength(1);
  expect(elicitationContent(schema, [
    { id: 'question_0', selectedOptions: ['Red'] },
    { id: 'question_0_note', selectedOptions: [], customInput: 'prefer red' },
  ])).toEqual({ question_0: 'Red' });
  expect(elicitationContent(schema, [
    { id: 'question_0', selectedOptions: [], customInput: 'Green' },
  ])).toEqual({ question_0_note: 'Green' });
});

describe('elicitationContent', () => {
  test('maps labels and typed values back to the schema values', () => {
    const content = elicitationContent(SCHEMA, [
      { id: 'strategy', selectedOptions: ['balanced'] },
      { id: 'files', selectedOptions: ['A', 'B'] },
      { id: 'confirm', selectedOptions: ['Yes'] },
      { id: 'note', selectedOptions: [], customInput: 'ship it' },
      { id: 'retries', selectedOptions: [], customInput: '3' },
    ]);
    expect(content).toEqual({
      strategy: 'balanced',
      files: ['src/a.ts', 'src/b.ts'],
      confirm: true,
      note: 'ship it',
      retries: 3,
    });
  });

  test('omits empty optional answers and does not invent a value', () => {
    expect(elicitationContent(SCHEMA, [
      { id: 'strategy', selectedOptions: ['conservative'] },
      { id: 'note', selectedOptions: [], customInput: '   ' },
    ])).toEqual({ strategy: 'conservative' });
  });
});

describe('PendingElicitations', () => {
  test('the dialog keeps the request id and the tool call it belongs to', () => {
    const queue = new PendingElicitations();
    const dialog = queue.add(42, {
      sessionId: 's1',
      toolCallId: 'call-7',
      mode: 'form',
      message: 'Which strategy?',
      requestedSchema: SCHEMA,
    });
    expect(dialog).toMatchObject({
      type: 'extension_ui_request',
      id: '42',
      method: 'ask',
      title: 'Which strategy?',
      toolCallId: 'call-7',
    });
    expect(dialog.questions?.map((question) => question.id)).toEqual([
      'strategy', 'files', 'confirm', 'note', 'retries',
    ]);
    expect(queue.take('42')?.id).toBe(42);
    expect(queue.size()).toBe(0);
  });
});
