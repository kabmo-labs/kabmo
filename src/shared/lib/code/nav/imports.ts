/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The imports of a file, reduced to the one question navigation asks: "which
 * specifier introduced this local name?".
 *
 * Syntax, not semantics. Every one of these forms is line-oriented in the
 * languages the editor opens, so a regex pass answers it in under a millisecond
 * and without a parser per language — the same trade the outline makes. A form
 * this does not recognise is a missing candidate, never a wrong one.
 */

export interface NavImport {
  /** The name the file uses, including an alias. */
  local: string;
  /** The module path as written (dots, slashes or backslashes). */
  specifier: string;
  /** A `from x import *` / wildcard import; its local is `*`. */
  wildcard?: boolean;
}

/** Split on commas at the top level (no nesting in these name lists). */
function splitNames(list: string): string[] {
  return list.split(',').map((part) => part.trim()).filter(Boolean);
}

/** `Name` or `Name as Alias` → the local name it introduces. */
function aliasOf(entry: string): string | null {
  const [original, alias] = entry.split(/\s+as\s+/);
  const local = (alias ?? original).trim();
  return /^[A-Za-z_$][\w$]*$/.test(local) ? local : null;
}

function parseTypeScriptClause(clause: string, specifier: string): NavImport[] {
  const out: NavImport[] = [];
  const named = /\{([^}]*)\}/.exec(clause);
  if (named) {
    for (const entry of splitNames(named[1])) {
      const local = aliasOf(entry.replace(/^type\s+/, '').trim());
      if (local) out.push({ local, specifier });
    }
  }
  const namespace = /\*\s+as\s+([\w$]+)/.exec(clause);
  if (namespace) out.push({ local: namespace[1], specifier });
  // The default import, when there is one: the bare name before a comma or the
  // `{`/`*` group.
  const fallback = /^\s*([A-Za-z_$][\w$]*)\s*(?:,|$)/.exec(clause)?.[1];
  if (fallback && fallback !== 'type') out.push({ local: fallback, specifier });
  return out;
}

function parseTypeScript(text: string): NavImport[] {
  const out: NavImport[] = [];
  for (const match of text.matchAll(/^[ \t]*import\s+(?:type\s+)?([^'"();]+?)\s+from\s+['"]([^'"]+)['"]/gm)) {
    out.push(...parseTypeScriptClause(match[1], match[2]));
  }
  // `const X = require('x')` and `const { a, b: c } = require('x')`.
  for (const match of text.matchAll(/^[ \t]*(?:const|let|var)\s+([^=]+?)\s*=\s*require\(\s*['"]([^'"]+)['"]\s*\)/gm)) {
    const target = match[1].trim();
    if (target.startsWith('{')) {
      for (const entry of splitNames(target.replace(/^\{|\}$/g, ''))) {
        const [original, alias] = entry.split(':');
        const local = (alias ?? original).trim();
        if (/^[A-Za-z_$][\w$]*$/.test(local)) out.push({ local, specifier: match[2] });
      }
    } else if (/^[A-Za-z_$][\w$]*$/.test(target)) {
      out.push({ local: target, specifier: match[2] });
    }
  }
  return out;
}

function parsePython(text: string): NavImport[] {
  const out: NavImport[] = [];
  const from = (specifier: string, names: string) => {
    for (const entry of splitNames(names.replace(/[()]/g, ''))) {
      if (entry === '*' || entry.startsWith('#')) continue;
      const local = aliasOf(entry);
      if (local) out.push({ local, specifier: specifier.replace(/\s+/g, '') });
    }
  };
  // A parenthesised name list is flattened onto its `from` line first, so the
  // single pass below still answers the imports in source order.
  const flattened = text.replace(
    /^[ \t]*from\s+([.\w]+)\s+import\s+\(([\s\S]*?)\)/gm,
    (_match, specifier: string, names: string) => `from ${specifier} import ${names.replace(/\s+/g, ' ')}`,
  );
  // One pass over both forms, so the answer keeps the source order (the test
  // pins it; a menu listing imports should read like the file).
  const statements = /^[ \t]*(?:from\s+([.\w]+)\s+import\s+([^\n#]+)|import\s+([^\n#]+))/gm;
  for (const match of flattened.matchAll(statements)) {
    if (match[1]) {
      from(match[1], match[2]);
      continue;
    }
    for (const entry of splitNames(match[3])) {
      const [original, alias] = entry.split(/\s+as\s+/);
      // `import os.path` binds `os`, while an alias binds itself.
      const local = (alias ?? original.split('.').shift() ?? '').trim();
      if (/^[A-Za-z_][\w]*$/.test(local)) out.push({ local, specifier: original.trim() });
    }
  }
  return out;
}

function goLocal(alias: string | undefined, specifier: string): string | null {
  if (alias === '_' || alias === '.') return null;
  if (alias) return alias;
  const last = specifier.split('/').pop() ?? '';
  return /^[A-Za-z_]\w*$/.test(last) ? last : null;
}

function parseGo(text: string): NavImport[] {
  const out: NavImport[] = [];
  for (const block of text.matchAll(/^[ \t]*import\s*\(([\s\S]*?)\)/gm)) {
    for (const line of block[1].matchAll(/^\s*(?:([A-Za-z_]\w*|\.|_)\s+)?["`]([^"`]+)["`]/gm)) {
      const local = goLocal(line[1], line[2]);
      if (local) out.push({ local, specifier: line[2] });
    }
  }
  for (const single of text.matchAll(/^[ \t]*import\s+(?:([A-Za-z_]\w*|\.|_)\s+)?["`]([^"`]+)["`]/gm)) {
    const local = goLocal(single[1], single[2]);
    if (local) out.push({ local, specifier: single[2] });
  }
  return out;
}

function parseJava(text: string): NavImport[] {
  const out: NavImport[] = [];
  for (const match of text.matchAll(/^[ \t]*import\s+(static\s+)?([\w.]+?)(\.\*)?;/gm)) {
    const path = match[2];
    if (match[3]) {
      out.push({ local: '*', specifier: path, wildcard: true });
      continue;
    }
    const parts = path.split('.');
    const local = parts.pop() ?? '';
    // A STATIC import names a member of a class, so the file to scan is the
    // class itself: `import static a.b.Util.log` opens `a/b/Util.java`.
    const specifier = match[1] ? parts.join('.') : path;
    if (local) out.push({ local, specifier });
  }
  return out;
}

function parsePhp(text: string): NavImport[] {
  const out: NavImport[] = [];
  for (const match of text.matchAll(/^[ \t]*use\s+(?:function\s+|const\s+)?\\?([^;]+);/gm)) {
    const statement = match[1].trim();
    const group = /^([\w\\]+)\\\{([^}]+)\}$/.exec(statement);
    if (group) {
      for (const entry of splitNames(group[2])) {
        const local = aliasOf(entry);
        if (local) out.push({ local, specifier: `${group[1]}\\${entry.split(/\s+as\s+/)[0].trim()}` });
      }
      continue;
    }
    const [specifier, alias] = statement.split(/\s+as\s+/);
    const local = (alias ?? specifier.split('\\').pop() ?? '').trim();
    if (/^[A-Za-z_$][\w$]*$/.test(local)) out.push({ local, specifier: specifier.trim() });
  }
  return out;
}

function rustEntries(specifier: string, alias: string | undefined): NavImport[] {
  if (specifier.endsWith('::*')) return [{ local: '*', specifier: specifier.slice(0, -3), wildcard: true }];
  const local = (alias ?? specifier.split('::').pop() ?? '').trim();
  if (!/^[A-Za-z_]\w*$/.test(local)) return [];
  return [{ local, specifier }];
}

function parseRust(text: string): NavImport[] {
  const out: NavImport[] = [];
  for (const match of text.matchAll(/^[ \t]*(?:pub\s+)?use\s+([^;]+);/gm)) {
    const statement = match[1].trim();
    const group = /^([\w:]+)::\{([^}]+)\}$/.exec(statement);
    if (group) {
      for (const entry of splitNames(group[2])) {
        const [inner, alias] = entry.split(/\s+as\s+/);
        out.push(...rustEntries(`${group[1]}::${inner.trim()}`, alias));
      }
      continue;
    }
    const [specifier, alias] = statement.split(/\s+as\s+/);
    out.push(...rustEntries(specifier.trim(), alias));
  }
  return out;
}

/**
 * Every import `language` writes, as local name → specifier.
 *
 * An unknown language answers an empty list; the resolver then falls back to
 * the current file, which is the only thing it can say without syntax.
 */
export function parseImports(language: string, text: string): NavImport[] {
  switch (language) {
    case 'typescript':
    case 'tsx':
    case 'javascript':
    case 'jsx':
      return parseTypeScript(text);
    case 'python':
      return parsePython(text);
    case 'go':
      return parseGo(text);
    case 'java':
      return parseJava(text);
    case 'php':
      return parsePhp(text);
    case 'rust':
      return parseRust(text);
    default:
      return [];
  }
}
