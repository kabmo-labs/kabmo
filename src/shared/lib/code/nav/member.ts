/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A member's declaration inside a type or an object literal.
 *
 * The outline reports class members and file-level declarations, not the fields
 * of an interface or the shape of a returned object — which is exactly where a
 * hook's callbacks live (`onChange`, `onScroll`). This scan is the narrow
 * answer for a receiver-based click: it looks for ONE name, in the file that
 * provides the receiver's type or value, and requires a declaration-shaped line
 * rather than any mention.
 *
 * It is a fallback, never the first answer: a class method or a module-level
 * function is already found by the outline.
 */

import { maskSource, type MaskStyle } from '@/shared/lib/code/outline/rules';
import { SCAN_BY_LANGUAGE } from '@/shared/lib/code/outline/scan';
import type { OutlineKind } from '@/shared/lib/code/outline/types';
import type { NavLocation } from '@/shared/lib/code/nav/types';
import { localDeclarations } from '@/shared/lib/code/nav/local';

interface MemberRule {
  kind: OutlineKind;
  re: RegExp;
}

const TS_MEMBER_RULES = (name: string): MemberRule[] => [
  {
    kind: 'method',
    re: new RegExp(
      String.raw`^\s*(?:(?:public|private|protected|static|async|readonly|override|abstract|declare|get|set)\s+)*(?:#)?(${name})\s*(?:<[^>]*>)?\s*\(`,
      'd',
    ),
  },
  {
    kind: 'method',
    re: new RegExp(
      String.raw`^\s*(?:readonly\s+)?(${name})\s*[?]?\s*:\s*(?:async\s+)?(?:\([^)]*\)\s*=>|[A-Za-z_$][\w$]*(?:<[^>]*>)?\s*=>)`,
      'd',
    ),
  },
  {
    kind: 'method',
    re: new RegExp(String.raw`^\s*(?:readonly\s+)?(${name})\s*=\s*(?:async\s*)?(?:\(|function)`, 'd'),
  },
  { kind: 'variable', re: new RegExp(String.raw`^\s*(?:readonly\s+)?(${name})\s*[?]?\s*:`, 'd') },
];

/**
 * Member declarations of `name` in `text`.
 *
 * TypeScript and JavaScript get the interface/object rules above; the other
 * languages reuse the exact declaration rules the outline already owns for a
 * method or a field.
 */
export function memberDeclarations(text: string, language: string, name: string): NavLocation[] {
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) return [];
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const spec = (SCAN_BY_LANGUAGE as Record<string, { mask?: string }>)[language];
  const style = spec?.mask;
  const lines = text.split('\n');
  const masked = style && style !== 'none' && style !== 'raw' ? maskSource(lines, style as MaskStyle) : lines;

  if (language === 'typescript' || language === 'tsx' || language === 'javascript' || language === 'jsx') {
    const rules = TS_MEMBER_RULES(escaped);
    const out: NavLocation[] = [];
    for (let index = 0; index < masked.length; index += 1) {
      const line = masked[index];
      if (!line.includes(name)) continue;
      for (const rule of rules) {
        const match = rule.re.exec(line);
        const start = match?.indices?.[1]?.[0];
        if (start === undefined) continue;
        out.push({ path: '', line: index + 1, column: start + 1, length: name.length, kind: rule.kind });
        if (out.length >= 20) return out;
        break;
      }
    }
    return out;
  }

  return localDeclarations(text, language, name).filter(
    (entry) => entry.kind === 'method' || entry.kind === 'variable' || entry.kind === 'function',
  );
}
