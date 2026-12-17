/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Prompt-snippet template rendering.
 *
 * Only whitelisted `{{name}}` / `{{input:label}}` tokens are interpreted. An
 * unknown token stays literal; a known variable with no value stays literal
 * and is reported in `missing`, so a snippet never sends an empty placeholder
 * where the operator expected a file path or selection.
 */
export interface SnippetRenderVars {
  file?: string;
  selection?: string;
  workspace?: string;
  branch?: string;
  date?: string;
  inputs?: Record<string, string>;
}

export interface SnippetRenderResult {
  text: string;
  missing: string[];
}

export const SNIPPET_VARIABLES = ['file', 'selection', 'workspace', 'branch', 'date'] as const;

const TOKEN_RE = /\{\{\s*([a-zA-Z][\w-]*)(?::([^}]*))?\s*\}\}/g;

/** The input labels a snippet body asks for, in order of first appearance. */
export function snippetInputs(body: string): string[] {
  const labels: string[] = [];
  for (const match of body.matchAll(TOKEN_RE)) {
    if (match[1] !== 'input') continue;
    const label = (match[2] ?? '').trim();
    if (label && !labels.includes(label)) labels.push(label);
  }
  return labels;
}

/** Render a snippet body with the supplied values. Pure; no I/O. */
export function renderSnippet(body: string, vars: SnippetRenderVars = {}): SnippetRenderResult {
  const missing: string[] = [];
  const date = vars.date ?? new Date().toISOString().slice(0, 10);
  const text = body.replace(TOKEN_RE, (token, rawName: string, rawArg?: string) => {
    const name = rawName.toLowerCase();
    const arg = (rawArg ?? '').trim();
    if (name === 'input') {
      const value = arg ? vars.inputs?.[arg] : undefined;
      if (value === undefined) {
        if (!missing.includes(token)) missing.push(token);
        return token;
      }
      return value;
    }
    if (!(SNIPPET_VARIABLES as readonly string[]).includes(name)) return token;
    const value = name === 'date' ? date : vars[name as keyof Omit<SnippetRenderVars, 'inputs'>];
    if (value === undefined || (name === 'selection' && value.trim() === '')) {
      if (!missing.includes(token)) missing.push(token);
      return token;
    }
    return value;
  });
  return { text, missing };
}

/** Render only when every token resolved; for callers that must not insert a placeholder. */
export function renderSnippetStrict(
  body: string,
  vars: SnippetRenderVars = {},
): { ok: true; text: string } | { ok: false; missing: string[] } {
  const result = renderSnippet(body, vars);
  return result.missing.length === 0
    ? { ok: true, text: result.text }
    : { ok: false, missing: result.missing };
}
