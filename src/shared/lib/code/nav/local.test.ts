import { describe, expect, test } from 'bun:test';
import { localDeclarations } from '@/shared/lib/code/nav/local';

const found = (language: string, text: string, name: string) =>
  localDeclarations(text, language, name).map((entry) => `${entry.kind}:${entry.line}:${entry.column}`);

describe('local declarations', () => {
  test('typescript finds a local const inside a function', () => {
    const text = ['export function run() {', '  const total = 1;', '  return total;', '}'].join('\n');
    expect(found('typescript', text, 'total')).toEqual(['constant:2:9']);
  });

  test('python finds a module-level assignment and a nested def', () => {
    const text = ['counter = 0', '', 'def main():', '    def inner():', '        pass', '    return inner'].join('\n');
    expect(found('python', text, 'counter')).toEqual(['variable:1:1']);
    expect(found('python', text, 'inner')).toEqual(['function:4:9']);
  });

  test('go separates a method from a function', () => {
    const text = ['func New() *Service {', '  return nil', '}', 'func (s *Service) Run() {}'].join('\n');
    expect(found('go', text, 'New')).toEqual(['function:1:6']);
    expect(found('go', text, 'Run')).toEqual(['method:4:19']);
  });

  test('java only accepts a declaration prefix for a method', () => {
    const text = ['public class Service {', '  public void run() {', '    helper();', '  }', '}'].join('\n');
    expect(found('java', text, 'run')).toEqual(['method:2:15']);
    // A bare call is not a declaration.
    expect(found('java', text, 'helper')).toEqual([]);
  });

  test('php finds a property and a method', () => {
    const text = ['class Service', '{', '    private string $name;', '    public function run(): void {}', '}'].join('\n');
    expect(found('php', text, 'name')).toEqual(['variable:3:21']);
    expect(found('php', text, 'run')).toEqual(['function:4:21']);
  });

  test('rust finds a local let and a fn', () => {
    const text = ['fn run() {', '    let mut total = 0;', '}', 'pub fn helper() {}'].join('\n');
    expect(found('rust', text, 'total')).toEqual(['variable:2:13']);
    expect(found('rust', text, 'helper')).toEqual(['function:4:8']);
  });

  test('a multi-line import list is not a declaration', () => {
    const text = [
      'import {',
      '  type BtwLifecycleHost,',
      '  runBtw,',
      "} from '@/server/lib/btw/lifecycle.server';",
      '',
      'export class Runtime implements BtwLifecycleHost {}',
    ].join('\n');
    expect(found('typescript', text, 'BtwLifecycleHost')).toEqual([]);
  });

  test('a side-effect import does not swallow the next line', () => {
    const text = ["import './register';", 'const target = 1;'].join('\n');
    expect(found('typescript', text, 'target')).toEqual(['constant:2:7']);
  });

  test('a real local type alias is still a declaration', () => {
    const text = ['type Options = { a: string };', 'export type { Options };'].join('\n');
    expect(found('typescript', text, 'Options')).toEqual(['type:1:6']);
  });

  test('a name inside a docstring is not a declaration', () => {
    const text = ['def run():', '    """', '    def hidden():', '    """', '    pass'].join('\n');
    expect(found('python', text, 'hidden')).toEqual([]);
  });

  test('an unknown language answers nothing', () => {
    expect(localDeclarations('const x = 1', 'markdown', 'x')).toEqual([]);
  });
});
