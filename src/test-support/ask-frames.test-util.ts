/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Frame fixtures for the ask/approval routing specs.
 *
 * Extracted because `ask-frames.test.ts` sits at the 350-line ceiling once the
 * 19.8.12 consent case is pinned; a second copy of the frame shapes is how two
 * specs drift into asserting different wire forms.
 */

import type { ChatMessageData } from '@/shared/types';
import type { ExtensionUiDialogRequest } from '@kabmo-labs/kabmo-chat/contracts/agent';

/** An assistant turn whose `ask` tool call asked `questions`, as the JSONL and
 *  the live stream both deliver it. */
export function askHistory(questions: string[]): ChatMessageData[] {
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

export function selectFrame(id: string, title: string): ExtensionUiDialogRequest {
  return { type: 'extension_ui_request', id, method: 'select', title, options: ['A (Recommended)', 'B', 'Other (type your own)'] };
}

/**
 * omp's TOOL-APPROVAL gate, exactly as it arrives over RPC: a `select` whose
 * title is omp's whole prompt and whose choices are "Approve" / "Deny"
 * (measured against 18.13.1).
 */
export function approvalGateFrame(id: string, title: string): ExtensionUiDialogRequest {
  return { type: 'extension_ui_request', id, method: 'select', title, options: ['Approve', 'Deny'] };
}

export function confirmFrame(id: string, title: string): ExtensionUiDialogRequest {
  return { type: 'extension_ui_request', id, method: 'confirm', title };
}
