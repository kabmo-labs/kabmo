import { describe, expect, test } from 'bun:test';
import { parseSloppyPatch, sloppyPaths, sloppyPatchFromArgs, sloppyTargetPath } from './sloppy-patch';

describe('parseSloppyPatch', () => {
  test('reads one anchor and its replacement rows', () => {
    const sections = parseSloppyPatch(
      ['@@:open queue.ts', '@@:find', 'function drain() {', '  flush(1);', '@@:rep', 'function drain() {', '  flush(2);'].join(
        '\n',
      ),
    );
    expect(sections).toHaveLength(1);
    expect(sections[0].path).toBe('queue.ts');
    expect(sections[0].hunks).toEqual([
      { find: ['function drain() {', '  flush(1);'], action: 'rep', body: ['function drain() {', '  flush(2);'] },
    ]);
  });

  test('keeps blank rows and every action header', () => {
    const [section] = parseSloppyPatch(
      [
        '@@:begin',
        '',
        '@@:open a.ts',
        '@@:find',
        'old',
        '@@:repn',
        '',
        'new',
        '@@:find',
        'anchor',
        '@@:before',
        'before',
        '@@:find',
        'anchor',
        '@@:after',
        'after',
        '@@:end',
      ].join('\n'),
    );
    expect(section.hunks.map((hunk) => hunk.action)).toEqual(['repn', 'before', 'after']);
    expect(section.hunks[0].body).toEqual(['', 'new']);
  });

  test('unquotes a control row escaped with one backslash', () => {
    const [section] = parseSloppyPatch(
      ['@@:open a.ts', '@@:find', '\\@@:open literal.ts', '@@:rep', '\\@@:rep'].join('\n'),
    );
    expect(section.hunks[0].find).toEqual(['@@:open literal.ts']);
    expect(section.hunks[0].body).toEqual(['@@:rep']);
  });

  test('merges repeated headers for one path and decodes JSON-quoted paths', () => {
    const sections = parseSloppyPatch(
      ['@@:open "dir/a b.ts"', '@@:find', 'x', '@@:rep', 'y', '@@:open dir/a b.ts', '@@:find', 'z', '@@:rep', 'w'].join(
        '\n',
      ),
    );
    expect(sections).toHaveLength(1);
    expect(sections[0].path).toBe('dir/a b.ts');
    expect(sections[0].hunks.map((hunk) => hunk.find)).toEqual([['x'], ['z']]);
  });

  test('ignores a payload of another dialect, a bare all path and stray prose', () => {
    expect(parseSloppyPatch('*** Begin Patch\n*** Update File: a.ts\n@@\n-old\n+new')).toEqual([]);
    expect(parseSloppyPatch('@@:open a.ts all\n@@:find\nx\n@@:rep\ny')[0].path).toBeUndefined();
    expect(parseSloppyPatch('@@:find\nx\n@@:rep\ny')).toEqual([]);
  });

  test('a hashline patch parses to no sections', () => {
    expect(parseSloppyPatch('[src/a.ts#AB12]\nPUT 1:\n+x')).toEqual([]);
  });
});

describe('args helpers', () => {
  test('reads input/_input/patch and names the first path', () => {
    const args = { _input: '@@:open b.ts\n@@:find\nx\n@@:rep\ny' };
    expect(sloppyTargetPath(args)).toBe('b.ts');
    expect(sloppyPatchFromArgs(args)?.text).toContain('@@:open b.ts');
    expect(sloppyTargetPath({ input: 'not a patch' })).toBeUndefined();
    expect(sloppyPatchFromArgs(undefined)).toBeUndefined();
  });

  test('sloppyPaths lists every file once, in order', () => {
    const text = [
      '@@:open a.ts',
      '@@:find',
      'x',
      '@@:rep',
      'y',
      '@@:open b.ts',
      '@@:find',
      'z',
      '@@:rep',
      'w',
      '@@:open a.ts',
      '@@:find',
      'q',
      '@@:rep',
      'r',
    ].join('\n');
    expect(sloppyPaths(text)).toEqual(['a.ts', 'b.ts']);
  });
});
