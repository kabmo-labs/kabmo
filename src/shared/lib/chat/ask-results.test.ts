/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The result shapes the ACP adapters actually send.
 *
 * opencode records the picked labels positionally in
 * `rawOutput.metadata.answers` and prints `"question"="answer"` prose; claude
 * only prints the prose. Both completed the tool, so the card must show the
 * answer it already delivered instead of redrawing the question as unanswered.
 */

import { describe, expect, test } from 'bun:test';
import { parseAskResult } from './ask-results';
import type { ToolCallData } from '@/shared/types';

const QUESTIONS = [
  { question: 'Koneksi ini buat ngoding stack apa?', header: 'Stack', options: [{ label: 'TypeScript / JS' }, { label: 'Go' }] },
  { question: 'Gaya respons yang kamu mau?', header: 'Gaya Respons', options: [{ label: 'Singkat & langsung (Recommended)' }, { label: 'Detail' }] },
  { question: 'Mau aku lanjut ngerjain apa setelah ini?', header: 'Lanjutan', options: [{ label: 'Cek repo/folder ini dulu' }] },
];

function askTool(overrides: Record<string, unknown>): ToolCallData {
  return {
    id: 'call_question',
    type: 'other',
    title: 'question',
    name: 'question',
    status: 'success',
    input: { questions: QUESTIONS },
    ...overrides,
  } as ToolCallData;
}

describe('parseAskResult', () => {
  test('opencode: positional metadata.answers align with the questions', () => {
    const answers = parseAskResult(askTool({
      details: {
        answers: [
          ['TypeScript / JS'],
          ['Singkat & langsung (Recommended)'],
          ['Cek repo/folder ini dulu'],
        ],
      },
    }), QUESTIONS as never);
    expect(answers).toEqual([
      { selectedOptions: ['TypeScript / JS'], timedOut: false },
      { selectedOptions: ['Singkat & langsung (Recommended)'], timedOut: false },
      { selectedOptions: ['Cek repo/folder ini dulu'], timedOut: false },
    ]);
  });

  test('opencode/claude: the `"question"="answer"` prose is parsed when metadata is absent', () => {
    const answers = parseAskResult(askTool({
      name: 'AskUserQuestion',
      output: 'Your questions have been answered: "Koneksi ini buat ngoding stack apa?"="TypeScript / JS", "Gaya respons yang kamu mau?"="Singkat & langsung (Recommended)", "Mau aku lanjut ngerjain apa setelah ini?"="Cek repo/folder ini dulu". You can now continue with the user\'s answers in mind.',
    }), QUESTIONS as never);
    expect(answers.map((answer) => answer?.selectedOptions[0])).toEqual([
      'TypeScript / JS',
      'Singkat & langsung (Recommended)',
      'Cek repo/folder ini dulu',
    ]);
  });
});
