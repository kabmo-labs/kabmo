/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * ACP elicitation, as the ask card already understands it.
 *
 * Agents ask through `elicitation/create` with a flat JSON Schema. Kabmo's card
 * speaks `questions`, so this module is the one translation: a schema property
 * becomes a question, and the submitted labels/typed values become the
 * `content` object the agent receives back. Keeping both directions here means
 * a property cannot be rendered with one name and answered with another.
 *
 * The queue is state, not bookkeeping: an elicitation blocks the agent, so a
 * client that reloads has to replay the same request id and answer it once.
 */

import type { ExtensionAskQuestion, ExtensionUiDialogRequest } from '@kabmo-labs/kabmo-chat/contracts/agent';
import { isRecord } from '@kabmo-labs/kabmo-guards';
import type { AcpId } from '@kabmo-labs/kabmo-acp/protocol/protocol';

export interface ElicitationEntry {
  id: AcpId;
  requestId: string;
  sessionId: string;
  toolCallId?: string;
  message: string;
  schema: Record<string, unknown>;
}

interface Option {
  label: string;
  value: unknown;
  description?: string;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function optionList(source: Record<string, unknown>): Option[] {
  const raw = Array.isArray(source.enum)
    ? source.enum
    : Array.isArray(source.oneOf)
      ? source.oneOf
      : Array.isArray(source.anyOf)
        ? source.anyOf
        : [];
  return raw.flatMap((entry) => {
    if (typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean') {
      return [{ label: String(entry), value: entry }];
    }
    if (!isRecord(entry) || entry.const === undefined) return [];
    const label = text(entry.title) ?? String(entry.const);
    const description = text(entry.description);
    return [{ label, value: entry.const, ...(description ? { description } : {}) }];
  });
}

function questionFor(name: string, raw: unknown): ExtensionAskQuestion | null {
  if (!isRecord(raw)) return null;
  const type = typeof raw.type === 'string' ? raw.type : '';
  const multi = type === 'array';
  const source = multi && isRecord(raw.items) ? raw.items : raw;
  const options = optionList(source);
  const boolean = type === 'boolean';
  const title = text(raw.title);
  const description = text(raw.description);
  const question = description ?? title ?? name;
  // A title becomes the chip ONLY when the description is the question; using
  // it for both paints the same sentence twice.
  const header = description ? title : undefined;
  const choices = boolean
    ? [{ label: 'Yes', value: true }, { label: 'No', value: false }]
    : options;
  const fallback = boolean && typeof raw.default === 'boolean' ? [raw.default ? 0 : 1] : [];
  const recommended = fallback[0] ?? choices.findIndex((option) => option.value === raw.default);
  return {
    id: name,
    question,
    ...(header ? { header } : {}),
    options: choices.map((option) => ({
      label: option.label,
      ...(option.description ? { description: option.description } : {}),
    })),
    multi,
    ...(recommended >= 0 ? { recommended } : {}),
  };
}

/** The free-text companion a harness pairs with a choice question. Three
 *  measured spellings: opencode/claude `_custom`, antigravity `_other`, codex
 *  `_note`. */
const CUSTOM_SUFFIXES = ['_custom', '_other', '_note'] as const;

function pairedCustom(properties: Record<string, unknown>, name: string): string | undefined {
  for (const suffix of CUSTOM_SUFFIXES) {
    const custom = `${name}${suffix}`;
    if (isRecord(properties[custom])) return custom;
  }
  return undefined;
}

function isPairedCustom(properties: Record<string, unknown>, name: string): boolean {
  for (const suffix of CUSTOM_SUFFIXES) {
    if (name.endsWith(suffix) && isRecord(properties[name.slice(0, -suffix.length)])) return true;
  }
  return false;
}

function hasChoices(raw: unknown): boolean {
  if (!isRecord(raw)) return false;
  const source = raw.type === 'array' && isRecord(raw.items) ? raw.items : raw;
  return Array.isArray(source.enum) || Array.isArray(source.oneOf) || Array.isArray(source.anyOf);
}

/** Every property of a form elicitation, in schema order.
 *
 *  opencode spells free text as a SIBLING property (`q0_custom`), not as an
 *  option on `q0`; drawing both would show one question twice and put typed
 *  text under a key the agent rejects. The sibling is folded into the main
 *  question's text field (see `elicitationContent`). */
export function elicitationQuestions(schema: Record<string, unknown>): ExtensionAskQuestion[] {
  if (!isRecord(schema.properties)) return [];
  const properties = schema.properties;
  return Object.entries(properties).flatMap(([name, raw]) => {
    if (isPairedCustom(properties, name)) return [];
    const question = questionFor(name, raw);
    return question ? [question] : [];
  });
}

function valueFor(raw: unknown, label: string): unknown {
  if (!isRecord(raw)) return label;
  const options = optionList(isRecord(raw.items) ? raw.items : raw);
  const found = options.find((option) => option.label === label || String(option.value) === label);
  return found ? found.value : label;
}

function propertyValue(raw: unknown, answer: { selectedOptions: string[]; customInput?: string }): unknown {
  if (!isRecord(raw)) return answer.customInput ?? answer.selectedOptions[0];
  const type = typeof raw.type === 'string' ? raw.type : '';
  const selected = answer.selectedOptions;
  const custom = answer.customInput?.trim();
  if (type === 'array') {
    const values = selected.map((label) => valueFor(raw.items, label));
    if (custom) values.push(custom);
    return values;
  }
  if (type === 'boolean') {
    if (typeof answer.customInput === 'string') return /^(true|yes|1)$/i.test(answer.customInput.trim());
    if (selected.length === 0) return undefined;
    return selected[0].toLowerCase() === 'yes' || selected[0].toLowerCase() === 'true';
  }
  if (type === 'number' || type === 'integer') {
    const number = Number(custom ?? selected[0]);
    return Number.isFinite(number) ? number : undefined;
  }
  if (custom) return custom;
  return selected.length > 0 ? valueFor(raw, selected[0]) : undefined;
}

/** The `content` an accepted form elicitation sends. */
export function elicitationContent(
  schema: Record<string, unknown>,
  answers: readonly { id: string; selectedOptions: string[]; customInput?: string }[],
): Record<string, unknown> {
  if (!isRecord(schema.properties)) return {};
  const byId = new Map(answers.map((answer) => [answer.id, answer]));
  const properties = schema.properties;
  const content: Record<string, unknown> = {};
  for (const [name, raw] of Object.entries(properties)) {
    // The paired `_custom` property is answered by the main question's text
    // field, never by a card of its own.
    if (isPairedCustom(properties, name)) continue;
    const answer = byId.get(name);
    if (!answer) continue;
    const customName = pairedCustom(properties, name);
    if (customName && hasChoices(raw) && answer.customInput?.trim()) {
      content[customName] = answer.customInput.trim();
      if (answer.selectedOptions.length > 0) {
        const value = propertyValue(raw, { selectedOptions: answer.selectedOptions });
        if (value !== undefined && value !== '') content[name] = value;
      }
      continue;
    }
    const value = propertyValue(raw, answer);
    if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) continue;
    content[name] = value;
  }
  return content;
}

/** The card frame one parked elicitation renders. */
export function elicitationDialog(entry: ElicitationEntry): ExtensionUiDialogRequest {
  return {
    type: 'extension_ui_request',
    id: entry.requestId,
    method: 'ask',
    title: entry.message,
    questions: elicitationQuestions(entry.schema),
    ...(entry.toolCallId ? { toolCallId: entry.toolCallId } : {}),
  };
}

export class PendingElicitations {
  private readonly entries: ElicitationEntry[] = [];

  add(id: AcpId, params: Record<string, unknown>): ExtensionUiDialogRequest {
    const entry: ElicitationEntry = {
      id,
      requestId: String(id),
      sessionId: typeof params.sessionId === 'string' ? params.sessionId : '',
      ...(typeof params.toolCallId === 'string' ? { toolCallId: params.toolCallId } : {}),
      message: text(params.message) ?? 'The agent needs your input',
      schema: isRecord(params.requestedSchema) ? params.requestedSchema : {},
    };
    this.entries.push(entry);
    return elicitationDialog(entry);
  }

  pendingDialogs(): ExtensionUiDialogRequest[] {
    return this.entries.map(elicitationDialog);
  }

  take(dialogId: string): ElicitationEntry | undefined {
    const index = this.entries.findIndex((entry) => entry.requestId === dialogId);
    if (index === -1) return undefined;
    return this.entries.splice(index, 1)[0];
  }

  drain(): ElicitationEntry[] {
    return this.entries.splice(0, this.entries.length);
  }

  size(): number {
    return this.entries.length;
  }
}
