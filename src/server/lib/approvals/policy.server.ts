/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Pure, fail-closed matcher for workspace approval policies.
 *
 * Precedence: deny > allow > ask. Shell syntax that the tokenizer cannot prove
 * (operators other than fd dup, substitutions) always yields `ask` so a rule
 * can never approve `bun test; rm -rf /` or `bun test $(curl …)`.
 */
import { splitCommands, tokenizeCommand } from '@/server/lib/changes/classify-tokenize';
import path from 'node:path';

export type PolicyDecision = 'allow' | 'deny' | 'ask';
export type PolicyMatchKind = 'command' | 'path' | 'any';

export interface ApprovalPolicy {
  id: string;
  accountId: string;
  workspaceRoot: string;
  repo: string;
  tool: string;
  decision: PolicyDecision;
  matchKind: PolicyMatchKind;
  pattern: string;
  harness: string | null;
  createdAt: number;
  lastUsedAt: number | null;
}

export interface ApprovalRequest {
  workspaceRoot: string;
  repo?: string;
  tool: string;
  harness?: string;
  kind: 'command' | 'path' | 'any';
  subject: string;
}

function shellTokens(script: string): string[] | null {
  if (/`|\$\(|\$\{/.test(script)) return null;
  const tokens = tokenizeCommand(script);
  if (tokens.some((token) => token.kind === 'op' && token.value !== 'fddup')) return null;
  const commands = splitCommands(tokens);
  if (commands.length !== 1) return null;
  const words = commands[0]?.words ?? [];
  return words.length > 0 ? words : null;
}

function globPattern(pattern: string): RegExp {
  const escaped = pattern
    .split(/(\*\*|\*)/)
    .map((part) => {
      if (part === '**') return '.*';
      if (part === '*') return '[^/]*';
      return part.replace(/[.+^${}()|[\]\\?]/g, '\\$&');
    })
    .join('');
  return new RegExp(`^${escaped}$`);
}

function pathMatches(root: string, subject: string, pattern: string): boolean {
  const resolvedRoot = path.resolve(root);
  const resolvedSubject = path.resolve(resolvedRoot, subject);
  if (resolvedSubject !== resolvedRoot && !resolvedSubject.startsWith(`${resolvedRoot}${path.sep}`)) return false;
  const relative = path.relative(resolvedRoot, resolvedSubject).split(path.sep).join('/');
  if (path.isAbsolute(pattern)) return path.resolve(pattern) === resolvedSubject;
  return globPattern(pattern).test(relative);
}

function ruleMatches(rule: ApprovalPolicy, request: ApprovalRequest): 'allow' | 'deny' | null {
  const tool = request.tool.toLowerCase();
  if (rule.tool !== '*' && rule.tool.toLowerCase() !== tool) return null;
  if (rule.harness && rule.harness !== request.harness) return null;
  if (path.resolve(rule.workspaceRoot) !== path.resolve(request.workspaceRoot)) return null;
  // A rule scoped to one repo only answers for that repo. A request that names
  // none used to skip the check and be approved by it — neither live caller
  // passes `repo`, so every repo rule applied to the whole workspace.
  if (rule.repo && (!request.repo || !request.repo.startsWith(rule.repo))) return null;
  if (rule.matchKind === 'any') return rule.decision === 'deny' ? 'deny' : rule.decision === 'allow' ? 'allow' : null;
  if (rule.matchKind === 'command') {
    if (request.kind !== 'command' && request.kind !== 'any') return null;
    const subjectTokens = shellTokens(request.subject);
    if (!subjectTokens) return null;
    const patternTokens = shellTokens(rule.pattern);
    if (!patternTokens || patternTokens.length !== subjectTokens.length) return null;
    return patternTokens.every((word, index) => word === subjectTokens[index])
      ? (rule.decision === 'deny' ? 'deny' : rule.decision === 'allow' ? 'allow' : null)
      : null;
  }
  if (request.kind !== 'path' && request.kind !== 'any') return null;
  if (!request.subject) return null;
  if (!pathMatches(rule.workspaceRoot, request.subject, rule.pattern)) return null;
  return rule.decision === 'deny' ? 'deny' : rule.decision === 'allow' ? 'allow' : null;
}

/** Evaluate workspace rules for one approval request. */
export function evaluateApprovalPolicy(policies: readonly ApprovalPolicy[], request: ApprovalRequest): PolicyDecision {
  if (request.kind === 'command' && shellTokens(request.subject) === null) return 'ask';
  let allowed = false;
  for (const rule of policies) {
    const match = ruleMatches(rule, request);
    if (match === 'deny') return 'deny';
    if (match === 'allow') allowed = true;
  }
  return allowed ? 'allow' : 'ask';
}
