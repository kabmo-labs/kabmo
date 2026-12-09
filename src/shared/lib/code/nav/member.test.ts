import { describe, expect, test } from 'bun:test';
import { memberDeclarations } from '@/shared/lib/code/nav/member';

const found = (language: string, text: string, name: string) =>
  memberDeclarations(text, language, name).map((entry) => `${entry.kind}:${entry.line}:${entry.column}`);

describe('memberDeclarations', () => {
  test('typescript interface fields, methods and arrow fields', () => {
    const text = [
      'export interface Binding {',
      '  ref: (element: HTMLElement | null) => void;',
      '  onScroll(): void;',
      '  onResize: (width: number) => void;',
      '}',
      'const api = {',
      '  onChange: async (next: string) => {',
      '    return next;',
      '  },',
      '  onFocus() {},',
      '};',
    ].join('\n');
    expect(found('typescript', text, 'ref')).toEqual(['method:2:3']);
    expect(found('typescript', text, 'onScroll')).toEqual(['method:3:3']);
    expect(found('typescript', text, 'onResize')).toEqual(['method:4:3']);
    expect(found('typescript', text, 'onChange')).toEqual(['method:7:3']);
    expect(found('typescript', text, 'onFocus')).toEqual(['method:10:3']);
  });

  test('a mention in a comment is not a declaration', () => {
    const text = ['// onScroll: not a field', 'const x = 1;'].join('\n');
    expect(found('typescript', text, 'onScroll')).toEqual([]);
  });

  test('other languages reuse their declaration rules', () => {
    expect(found('python', 'class A:\n    def on_scroll(self):\n        pass\n', 'on_scroll')).toEqual(['function:2:9']);
    expect(found('rust', 'impl A {\n    fn on_scroll(&self) {}\n}\n', 'on_scroll')).toEqual(['function:2:8']);
    expect(found('java', 'public class A {\n    public void onScroll() {}\n}\n', 'onScroll')).toEqual(['method:2:17']);
  });
});
