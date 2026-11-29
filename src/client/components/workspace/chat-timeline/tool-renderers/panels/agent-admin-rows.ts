/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The rows the agent-control panel draws, from the arguments of the tools that
 * manage the agent itself.
 *
 * Measured on `agy acp` 1.5.3: `manage_task`, `manage_subagents`,
 * `define_subagent`, `send_message`, `schedule` and `ask_question` arrive as
 * `kind:"other"` with capitalised argument keys (`Action`, `Prompt`, `Role`, …)
 * and NO result payload. They were left to the JSON fallback, which hid the one
 * fact the call carries — its action and target — behind a raw document.
 *
 * The normalizer is pure so the panel is presentation only. It reads the
 * adapter's spelling, never invents a field: a result the agent did not report
 * is named as missing, and an unknown argument is printed under its own key.
 */

import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';

export interface AgentAdminField {
  label: string;
  value: string;
  mono?: boolean;
  block?: boolean;
}

export interface AgentAdminQuestion {
  question: string;
  options: string[];
}

export interface AgentAdminView {
  /** The card's own noun ("Subagent", "Scheduled run", …). */
  title: string;
  /** The verb the call names (`list`, `kill`, `send_input`). */
  action?: string;
  questions: AgentAdminQuestion[];
  fields: AgentAdminField[];
  /** A sentence for a fact the adapter did not send (no result, no answer). */
  note?: string;
}

const TITLES: Readonly<Record<string, string>> = {
  manage_task: 'Background task',
  manage_subagents: 'Subagent',
  define_subagent: 'Subagent definition',
  send_message: 'Message',
  schedule: 'Scheduled run',
  ask_question: 'Question',
  // opencode's spelling of the same control-plane verb.
  question: 'Question',
};

const LABELS: Readonly<Record<string, string>> = {
  Name: 'Name',
  Description: 'Description',
  Recipient: 'Recipient',
  TaskId: 'Task id',
  ConversationIds: 'Conversation ids',
  DurationSeconds: 'Duration',
  Prompt: 'Prompt',
  Message: 'Message',
  SystemPrompt: 'System prompt',
  Role: 'Role',
  TypeName: 'Type',
};

const BLOCK_KEYS: Readonly<Record<string, true>> = {
  Description: true,
  Prompt: true,
  Message: true,
  SystemPrompt: true,
};

const MONO_KEYS: Readonly<Record<string, true>> = {
  Recipient: true,
  TaskId: true,
  ConversationIds: true,
};

/** Identity before prose, so the card reads the same whatever order the
 *  adapter serialised its arguments in. */
const FIELD_ORDER: readonly string[] = [
  'Name', 'Role', 'TypeName', 'Recipient', 'TaskId', 'ConversationIds',
  'DurationSeconds', 'Description', 'Prompt', 'Message', 'SystemPrompt',
];

function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((entry) => (typeof entry === 'string' ? entry : JSON.stringify(entry))).join('\n');
  return JSON.stringify(value, null, 2) ?? '';
}

function readQuestions(value: unknown): AgentAdminQuestion[] {
  if (!Array.isArray(value)) return [];
  const questions: AgentAdminQuestion[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const question = typeof record.question === 'string' ? record.question.trim() : '';
    if (!question) continue;
    const options = Array.isArray(record.options)
      ? record.options.flatMap((option) => {
        if (typeof option === 'string') return option ? [option] : [];
        if (!option || typeof option !== 'object') return [];
        const label = (option as Record<string, unknown>).label;
        return typeof label === 'string' && label ? [label] : [];
      })
      : [];
    questions.push({ question, options });
  }
  return questions;
}

function humanKey(key: string): string {
  return LABELS[key] ?? key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
}

export function agentAdminView(tool: ToolCallData): AgentAdminView {
  const input = tool.input && typeof tool.input === 'object' && !Array.isArray(tool.input)
    ? (tool.input as Record<string, unknown>)
    : {};
  const name = (tool.name ?? tool.type ?? '').toLowerCase();
  const action = typeof input.Action === 'string' && input.Action ? input.Action : undefined;
  const questions = readQuestions(input.questions);
  const collected: Array<{ key: string; field: AgentAdminField }> = [];

  for (const [key, value] of Object.entries(input)) {
    if (key === 'Action' || key === 'questions') continue;
    if (value === undefined || value === null || value === '') continue;
    const duration = key === 'DurationSeconds' && typeof value === 'number'
      ? `${value} second${value === 1 ? '' : 's'}`
      : undefined;
    collected.push({
      key,
      field: {
        label: humanKey(key),
        value: duration ?? asText(value),
        ...(MONO_KEYS[key] ? { mono: true } : {}),
        ...(BLOCK_KEYS[key] ? { block: true } : {}),
      },
    });
  }

  const rank = (key: string) => {
    const index = FIELD_ORDER.indexOf(key);
    return index === -1 ? FIELD_ORDER.length : index;
  };
  collected.sort((a, b) => rank(a.key) - rank(b.key));
  const fields = collected.map((entry) => entry.field);

  const settled = tool.status === 'success' || tool.status === 'error' || tool.status === 'aborted';
  // A settled ask says nothing about an answer: the next user message IS the
  // answer channel, so the card cannot know whether one arrived.
  const note = name === 'ask_question' || name === 'question'
    ? settled
      ? undefined
      : 'The agent waits for your next message as the answer.'
    : settled && !tool.output
      ? 'The agent did not report a result for this call.'
      : undefined;

  return {
    title: TITLES[name] ?? 'Agent call',
    ...(action ? { action } : {}),
    questions,
    fields,
    ...(note ? { note } : {}),
  };
}
