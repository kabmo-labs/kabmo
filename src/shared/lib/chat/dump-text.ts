/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The plain-text `/dump`: the same four things omp's TUI copies — system
 * prompt, tool definitions, the conversation, and each tool call's result.
 *
 * Kept as a pure formatter so the route is only I/O and the shape can be pinned
 * without a live agent. No redaction: the operator asked for their own context,
 * and omp's dump carries the same raw text.
 */

import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';

export interface DumpTool {
  name: string;
  description?: string;
  parameters?: unknown;
}

export interface DumpInput {
  sessionId: string;
  model?: string | null;
  thinkingLevel?: string | null;
  systemPrompt: string[];
  tools: DumpTool[];
  messages: ChatMessageData[];
}

function roleLabel(role: ChatMessageData['role']): string {
  return role === 'user' ? 'USER' : role === 'ai' ? 'ASSISTANT' : role.toUpperCase();
}

export function buildDumpText(input: DumpInput): string {
  const lines: string[] = [];
  lines.push(`# Kabmo dump — ${input.sessionId}`);
  lines.push('');
  if (input.model) lines.push(`Model: ${input.model}`);
  if (input.thinkingLevel) lines.push(`Thinking: ${input.thinkingLevel}`);
  lines.push(`Messages: ${input.messages.length}`);
  lines.push('');

  lines.push('## System prompt');
  lines.push('');
  if (input.systemPrompt.length === 0) {
    lines.push('(unavailable: the session has no live agent)');
  } else {
    for (const block of input.systemPrompt) {
      lines.push(block);
      lines.push('');
    }
  }

  lines.push('## Tools');
  lines.push('');
  if (input.tools.length === 0) lines.push('(none reported)');
  for (const tool of input.tools) {
    lines.push(`### ${tool.name}`);
    if (tool.description) lines.push(tool.description);
    if (tool.parameters !== undefined && tool.parameters !== null) {
      lines.push('```json');
      lines.push(JSON.stringify(tool.parameters, null, 2));
      lines.push('```');
    }
    lines.push('');
  }

  lines.push('## Messages');
  lines.push('');
  for (const message of input.messages) {
    lines.push(`### ${roleLabel(message.role)}${message.model ? ` · ${message.model}` : ''}`);
    if (message.content.trim()) lines.push(message.content);
    if (message.notice?.trim()) lines.push(`[notice] ${message.notice}`);
    const thinking = typeof message.thinking === 'string'
      ? message.thinking
      : message.thinking && typeof message.thinking === 'object' ? message.thinking.thought : '';
    if (thinking?.trim()) {
      lines.push('');
      lines.push('[thinking]');
      lines.push(thinking);
    }
    for (const tool of message.toolCalls ?? []) {
      lines.push('');
      lines.push(`[tool ${tool.type}]${tool.command ? ` ${tool.command}` : ''}`);
      if (tool.output?.trim()) lines.push(tool.output);
      if (tool.error?.trim()) lines.push(`[error] ${tool.error}`);
    }
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}