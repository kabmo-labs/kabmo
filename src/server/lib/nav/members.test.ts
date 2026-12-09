import { describe, expect, test } from 'bun:test';
import { jsxAttributeElement } from '@/server/lib/nav/members';

const at = (text: string, needle: string) => {
  const start = text.indexOf(needle);
  expect(start).toBeGreaterThanOrEqual(0);
  return jsxAttributeElement(text, start, start + needle.length);
};

describe('jsxAttributeElement', () => {
  test('a capitalised tag names the component', () => {
    expect(at('<Panel onScroll={() => undefined} />', 'onScroll')).toBe('Panel');
    expect(at('<Panel\n  onScroll={handler}\n/>', 'onScroll')).toBe('Panel');
  });

  test('a lowercase tag is a DOM element, not a component', () => {
    expect(at('<div onScroll={handler} />', 'onScroll')).toBeNull();
  });

  test('a comparison or a value read is not an attribute', () => {
    expect(at('{x < B && onScroll === y}', 'onScroll')).toBeNull();
    expect(at('<Panel onScroll />', 'onScroll')).toBeNull();
  });

  test('an attribute after the tag has closed is not inside it', () => {
    expect(at('<Panel />\nconst onScroll = 1;', 'onScroll')).toBeNull();
  });
});
