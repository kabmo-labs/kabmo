/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The approval gate, as omp actually sends it.
 *
 * Over RPC the gate is a `select` frame, not a `confirm`: omp's RPC UI context
 * has no `approve` member, so `requestApproval` falls back to its `select`
 * branch. The title carries omp's WHOLE prompt, newline-separated, and the
 * options are the approval choices. Both shapes are measured against omp
 * 18.13.1 — the frames below are the ones it produces, verbatim.
 */

import { describe, expect, test } from 'bun:test';

import {
  isApprovalGateFrame,
  isPlanApprovalFrame,
  isTextToolCallConsentFrame,
  parseApprovalPrompt,
} from '@/shared/lib/chat/omp/approval-gate';

/** omp's gate for a restricted-folder read, as `requestApproval` builds it. */
const RESTRICTED_READ = [
  'Allow tool: read',
  'Reason: Restricted folder: /tmp/livetest/secret',
  'Path: /tmp/livetest/secret/creds.txt',
].join('\n');

/** omp's gate for a bash call under `always-ask`. */
const BASH_GATE = ['Allow tool: bash', 'Command: ls -la /tmp/livetest'].join('\n');

/** omp 19.8.12's in-band text-tool-call consent select, verbatim title shape. */
const TEXT_TOOL_CONSENT_TITLE = [
  'Dangerously enable in-band text tool calls?',
  '',
  'kenari-jatis/deepseek-v4.1-flash tried to run this tool call by writing plain text. Nothing ran.',
  '  bash',
  '    command: rm -rf /tmp/x',
  '',
  'Anything the model reads (a file, a web page, an image) can get it to write out a tool call, and omp cannot tell that from a call it meant to make. If enabled, such calls from this model run like any other, under your approval mode, in this and every later session.',
].join('\n');

const TEXT_TOOL_CONSENT_OPTIONS = ['Keep off (recommended)', 'Dangerously enable for this model (saved)'];

describe('isApprovalGateFrame', () => {
  test('an approval prompt is a gate', () => {
    expect(isApprovalGateFrame({ title: RESTRICTED_READ, options: ['Approve', 'Deny'] })).toBe(true);
    expect(isApprovalGateFrame({ title: BASH_GATE, options: ['Approve', 'Deny'] })).toBe(true);
    // omp offers a scoped choice when the approval scope allows one.
    expect(
      isApprovalGateFrame({ title: BASH_GATE, options: ['Approve', 'Approve write for this session', 'Deny'] })
    ).toBe(true);
  });

  test('an ask question is not a gate', () => {
    // The question's own title, which is what a card claims a dialog by.
    expect(isApprovalGateFrame({ title: 'Which language?', options: ['Python', 'Other (type your own)'] })).toBe(false);
    // omp's grouped ask frame carries NO title at all.
    expect(isApprovalGateFrame({ title: '', options: [] })).toBe(false);
    expect(isApprovalGateFrame({ title: undefined })).toBe(false);
    expect(isApprovalGateFrame({ title: null })).toBe(false);
  });

  test('the match is on omp\'s own prefix, not on a substring', () => {
    // A question that merely CONTAINS the words is not a gate.
    expect(isApprovalGateFrame({ title: 'Should I allow tool: write here?', options: ['Approve', 'Deny'] })).toBe(false);
    // The prefix must lead, after trimming and case folding.
    expect(isApprovalGateFrame({ title: '  allow tool: read\nPath: /tmp/x', options: ['Approve', 'Deny'] })).toBe(true);
    expect(isApprovalGateFrame({ title: 'ALLOW TOOL: read', options: ['Approve', 'Deny'] })).toBe(true);
  });

  test('19.8.3 plan approval is not a tool gate', () => {
    const plan = {
      approval: true,
      title: 'Approve plan "Refactor importer" and start implementation?\n\nPreview',
      options: ['Approve and execute', 'Refine plan'],
      planFilePath: '/tmp/refactor-importer-plan.md',
    };
    expect(isPlanApprovalFrame(plan)).toBe(true);
    expect(isApprovalGateFrame(plan)).toBe(false);
    expect(isPlanApprovalFrame({ approval: true, planFilePath: '  ' })).toBe(false);
  });

  test("19.5.1's `approval` marker is authoritative without a title shape", () => {
    // omp 19.5.1 sets `approval: true` on the `select` it raises for a
    // permission and omits it on every other dialog, so the flag alone decides
    // — including a prompt whose title is not "Allow tool: …".
    expect(isApprovalGateFrame({ approval: true, title: 'Grant workspace write?', options: ['Approve', 'Deny'] })).toBe(
      true
    );
    // The flag is absent on an ask dialog, which stays a question.
    expect(isApprovalGateFrame({ title: 'Which language?', options: ['Python', 'Other (type your own)'] })).toBe(false);
  });

  test('19.8.12 text-tool-call consent is its own select, not a gate', () => {
    const consent = { title: TEXT_TOOL_CONSENT_TITLE, options: TEXT_TOOL_CONSENT_OPTIONS };
    expect(isTextToolCallConsentFrame(consent)).toBe(true);
    expect(isApprovalGateFrame(consent)).toBe(false);
    // A model-authored ask question that used the same title is still a
    // question, answered through its card, not the consent body.
    expect(
      isTextToolCallConsentFrame({ title: TEXT_TOOL_CONSENT_TITLE, options: ['Yes', 'No'] }),
    ).toBe(false);
    expect(isTextToolCallConsentFrame({ title: 'Which language?', options: TEXT_TOOL_CONSENT_OPTIONS })).toBe(false);
    expect(isTextToolCallConsentFrame({ title: TEXT_TOOL_CONSENT_TITLE })).toBe(false);
    // A permission gate never shares the consent rendering even if its title
    // were edited upstream.
    expect(
      isTextToolCallConsentFrame({ title: TEXT_TOOL_CONSENT_TITLE, options: TEXT_TOOL_CONSENT_OPTIONS, approval: true }),
    ).toBe(false);
  });

  test('the CHOICES must be omp\'s approval choices', () => {
    // A model-authored question can carry the same title; it is still a
    // question, and it is answered through its own card with its own options.
    expect(isApprovalGateFrame({ title: RESTRICTED_READ, options: ['Yes', 'No'] })).toBe(false);
    // A gate always carries its choices.
    expect(isApprovalGateFrame({ title: RESTRICTED_READ, options: [] })).toBe(false);
    expect(isApprovalGateFrame({ title: RESTRICTED_READ })).toBe(false);
  });
});

describe('parseApprovalPrompt', () => {
  test('splits the tool, the reason and the details', () => {
    const prompt = parseApprovalPrompt(RESTRICTED_READ);
    expect(prompt).not.toBeNull();
    expect(prompt?.tool).toBe('read');
    expect(prompt?.reason).toBe('Restricted folder: /tmp/livetest/secret');
    expect(prompt?.details).toEqual(['Path: /tmp/livetest/secret/creds.txt']);
  });

  test('a gate with no reason keeps its details', () => {
    const prompt = parseApprovalPrompt(BASH_GATE);
    expect(prompt?.tool).toBe('bash');
    expect(prompt?.reason).toBeUndefined();
    expect(prompt?.details).toEqual(['Command: ls -la /tmp/livetest']);
  });

  test('a title that is not an approval prompt is not one', () => {
    expect(parseApprovalPrompt('Which language?')).toBeNull();
    expect(parseApprovalPrompt('')).toBeNull();
    expect(parseApprovalPrompt(undefined)).toBeNull();
    expect(parseApprovalPrompt(null)).toBeNull();
  });

  test('the reason is not repeated among the details', () => {
    // The reason is omp's own line; leaving it in the details too would
    // print it twice.
    const prompt = parseApprovalPrompt(RESTRICTED_READ);
    expect(prompt?.details.some((detail) => detail.startsWith('Reason:'))).toBe(false);
  });

  test('every detail line survives the split', () => {
    const prompt = parseApprovalPrompt(
      ['Allow tool: write', 'Reason: Restricted folder: /tmp/x', 'Path: /tmp/x/a.txt', 'Content: 3 lines'].join('\n'),
    );
    expect(prompt?.details).toEqual(['Path: /tmp/x/a.txt', 'Content: 3 lines']);
  });
});
