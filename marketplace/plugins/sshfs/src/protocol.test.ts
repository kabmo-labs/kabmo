/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The mount form's rules, exercised where a user meets them: a host with the
 * username in it, a relative root, a duplicate name, a port that is not one.
 */

import { describe, expect, test } from 'bun:test';

import { parseConfig, parseConfigs, parseRelativePath } from './protocol';

function config(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { name: 'prod', host: '10.0.0.5', ...overrides };
}

describe('parseConfig', () => {
  test('keeps the documented fields and defaults nothing it should not', () => {
    const parsed = parseConfig(config({ group: 'SIT', user: 'deploy', port: 2222, root: '/srv/app/', keyPath: '~/.ssh/id' }));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value).toEqual({
      name: 'prod',
      group: 'SIT',
      host: '10.0.0.5',
      user: 'deploy',
      port: 2222,
      root: '/srv/app',
      keyPath: '~/.ssh/id',
    });
  });

  test('refuses the username smuggled into the host field', () => {
    const parsed = parseConfig(config({ host: 'deploy@10.0.0.5' }));
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error).toContain('User field');
  });

  test('refuses a relative root and a traversing root', () => {
    const relative = parseConfig(config({ root: 'srv/app' }));
    expect(relative.ok).toBe(false);
    const traversal = parseConfig(config({ root: '/srv/../etc' }));
    expect(traversal.ok).toBe(false);
  });

  test('refuses a port outside the SSH range and a non-integer', () => {
    expect(parseConfig(config({ port: 0 })).ok).toBe(false);
    expect(parseConfig(config({ port: 70000 })).ok).toBe(false);
    expect(parseConfig(config({ port: 22.5 })).ok).toBe(false);
  });

  test('refuses a name with a control character', () => {
    expect(parseConfig(config({ name: 'prod\u0000' })).ok).toBe(false);
  });

  test('collapses repeated slashes in a root', () => {
    const parsed = parseConfig(config({ root: '//srv//app' }));
    expect(parsed.ok && parsed.value.root).toBe('/srv/app');
  });
});

describe('parseConfigs', () => {
  test('refuses two mounts with one name', () => {
    const parsed = parseConfigs([config(), config({ host: '10.0.0.6' })]);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error).toContain('duplicate');
  });

  test('accepts distinct names', () => {
    const parsed = parseConfigs([config(), config({ name: 'stage', host: '10.0.0.6' })]);
    expect(parsed.ok && parsed.value.length).toBe(2);
  });
});

describe('parseRelativePath', () => {
  test('normalizes a leading slash and collapses empty segments', () => {
    const parsed = parseRelativePath('/src//app.ts');
    expect(parsed.ok && parsed.value).toBe('src/app.ts');
  });

  test('refuses traversal, backslashes and NUL', () => {
    expect(parseRelativePath('../etc/passwd').ok).toBe(false);
    expect(parseRelativePath('src/../../etc').ok).toBe(false);
    expect(parseRelativePath('src\\app.ts').ok).toBe(false);
    expect(parseRelativePath('src/\u0000app').ok).toBe(false);
  });

  test('accepts the root as an empty path', () => {
    const parsed = parseRelativePath('');
    expect(parsed.ok && parsed.value).toBe('');
  });
});
