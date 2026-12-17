/**
 * Tiny dependency-free semantic-version helpers for the update checker.
 * Numeric segments drive the core comparison; metadata after `+` is ignored
 * and a `-` suffix orders pre-releases below the release and against each
 * other (`rc.3` > `rc.1`), so release-candidate updates are not invisible.
 */

/** Strip a leading `v`/`V` and surrounding whitespace. */
export function normalizeVersion(v: string): string {
  return v.trim().replace(/^[vV]/, '');
}

interface ParsedVersion {
  core: number[];
  prerelease: string[] | null;
}

function parseVersion(v: string): ParsedVersion {
  const withoutBuild = normalizeVersion(v).split('+')[0] ?? '';
  const dash = withoutBuild.indexOf('-');
  const coreText = dash < 0 ? withoutBuild : withoutBuild.slice(0, dash);
  const preText = dash < 0 ? '' : withoutBuild.slice(dash + 1);
  const core = coreText.split('.').map((segment) => (/^\d+$/.test(segment) ? Number.parseInt(segment, 10) : 0));
  const prerelease = preText.length > 0 ? preText.split('.') : null;
  return { core, prerelease };
}

function toSegments(v: string): number[] {
  return parseVersion(v).core;
}

function comparePrerelease(a: string[], b: string[]): number {
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const x = a[i];
    const y = b[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xNumeric = /^\d+$/.test(x);
    const yNumeric = /^\d+$/.test(y);
    if (xNumeric && yNumeric) {
      const order = Number.parseInt(x, 10) - Number.parseInt(y, 10);
      if (order !== 0) return order > 0 ? 1 : -1;
      continue;
    }
    if (xNumeric !== yNumeric) return xNumeric ? -1 : 1;
    return x > y ? 1 : -1;
  }
  return 0;
}

/** Compare two versions: -1 when a < b, 0 when equal, 1 when a > b. */
export function compareVersions(a: string, b: string): number {
  const left = parseVersion(a);
  const right = parseVersion(b);
  const length = Math.max(left.core.length, right.core.length);
  for (let i = 0; i < length; i += 1) {
    const x = left.core[i] ?? 0;
    const y = right.core[i] ?? 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  if (!left.prerelease && !right.prerelease) return 0;
  if (!left.prerelease) return 1;
  if (!right.prerelease) return -1;
  return comparePrerelease(left.prerelease, right.prerelease);
}

/** True when `latest` is strictly newer than `current`. */
export function isNewer(latest: string, current: string): boolean {
  return compareVersions(latest, current) > 0;
}

/**
 * A plugin's declared host requirement, as a version range.
 *
 * The grammar is deliberately the subset a plugin manifest needs and nothing
 * more — `^`, `~`, the four comparisons, `=`, a bare exact version, and
 * space-separated conjunctions. It is parsed HERE, against the same segment
 * arithmetic the update check uses, rather than by a range library: two
 * implementations would eventually disagree about `1.2` vs `1.2.0`, and the
 * disagreement would show up as a plugin refused (or admitted) for the wrong
 * reason. A range that does not parse is not a pass — `satisfiesRange` answers
 * false, and `isValidRange` is what lets the caller report it as malformed
 * instead of as a mismatch.
 */
interface RangeToken {
  operator: '^' | '~' | '>=' | '<=' | '>' | '<' | '=';
  version: string;
}

const RANGE_TOKEN_RE = /^(\^|~|>=|<=|>|<|=)?(\d+(?:\.\d+)*)$/;

/** Parse a range into its comparisons, `[]` for "any", or null when malformed. */
function parseRange(range: string): RangeToken[] | null {
  const text = range.trim();
  if (!text || text === '*') return [];
  const tokens: RangeToken[] = [];
  for (const part of text.split(/\s+/)) {
    const match = RANGE_TOKEN_RE.exec(part);
    if (!match) return null;
    tokens.push({ operator: (match[1] as RangeToken['operator'] | undefined) ?? '=', version: match[2] as string });
  }
  return tokens;
}

/** True when the range is one of the supported forms; a malformed range is not a pass. */
export function isValidRange(range: string): boolean {
  return parseRange(range) !== null;
}

function matchesToken(version: string, token: RangeToken): boolean {
  const order = compareVersions(version, token.version);
  switch (token.operator) {
    case '>':
      return order > 0;
    case '>=':
      return order >= 0;
    case '<':
      return order < 0;
    case '<=':
      return order <= 0;
    case '=':
      return order === 0;
    case '~': {
      // Same major.minor, at or above the range's version.
      const v = toSegments(version);
      const t = toSegments(token.version);
      return order >= 0 && v[0] === t[0] && v[1] === t[1];
    }
    case '^': {
      // Compatible-with: the same major for a 1.x+ range, the same minor for a
      // 0.x one (a 0.x minor is the breaking unit).
      const v = toSegments(version);
      const t = toSegments(token.version);
      if ((t[0] ?? 0) > 0) return order >= 0 && v[0] === t[0];
      return order >= 0 && v[0] === t[0] && v[1] === t[1];
    }
  }
}

/** True when `version` satisfies `range`; a malformed range answers false. */
export function satisfiesRange(version: string, range: string): boolean {
  const tokens = parseRange(range);
  if (!tokens) return false;
  return tokens.every((token) => matchesToken(version, token));
}
