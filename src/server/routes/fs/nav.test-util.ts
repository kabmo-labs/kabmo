import { afterEach, expect } from 'bun:test';
import fs from 'fs';
import path from 'path';
import { navLoader, implementationsLoader, referencesLoader } from '@/server/routes/fs/nav';
import type { NavImplementationResult, NavReferencesResult, NavSymbolResult } from '@/shared/lib/code/nav/types';

/** 1-based line/column of the Nth occurrence of `needle`. */
export function positionOf(text: string, needle: string, occurrence = 0): { line: number; column: number } {
  let index = -1;
  for (let i = 0; i <= occurrence; i += 1) index = text.indexOf(needle, index + 1);
  expect(index).toBeGreaterThanOrEqual(0);
  const before = text.slice(0, index);
  return { line: before.split('\n').length, column: index - (before.lastIndexOf('\n') + 1) + 1 };
}

/**
 * One fixture root PER TEST FILE.
 *
 * The three nav suites used to share `tmp-nav`; each file's cleanup deleted the
 * directory a sibling was still writing into, which is a race between files,
 * not inside one.
 */
export function useNavFixtures(prefix: string) {
  const DIR = path.join(process.cwd(), `tmp-nav-${prefix}`);
  afterEach(() => {
    fs.rmSync(DIR, { recursive: true, force: true });
  });

  function write(relPath: string, text: string): void {
    const target = path.join(DIR, relPath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }

  async function nav(
    root: string,
    relPath: string,
    text: string,
    needle: string,
    occurrence = 0,
  ): Promise<NavSymbolResult | null> {
    const position = positionOf(text, needle, occurrence);
    const url = new URL('http://localhost/api/fs/nav');
    url.searchParams.set('root', path.join(DIR, root));
    url.searchParams.set('path', relPath);
    url.searchParams.set('line', String(position.line));
    url.searchParams.set('column', String(position.column));
    const response = await navLoader({ request: new Request(url) } as never);
    expect(response.status).toBe(200);
    return (await response.json()) as NavSymbolResult | null;
  }

  async function implementations(
    root: string,
    language: string,
    name: string,
    member?: string,
  ): Promise<NavImplementationResult> {
    const url = new URL('http://localhost/api/fs/nav/implementations');
    url.searchParams.set('root', path.join(DIR, root));
    url.searchParams.set('name', name);
    url.searchParams.set('language', language);
    if (member) url.searchParams.set('member', member);
    const response = await implementationsLoader({ request: new Request(url) } as never);
    expect(response.status).toBe(200);
    return (await response.json()) as NavImplementationResult;
  }

  async function references(root: string, language: string, name: string): Promise<NavReferencesResult> {
    const url = new URL('http://localhost/api/fs/nav/references');
    url.searchParams.set('root', path.join(DIR, root));
    url.searchParams.set('name', name);
    url.searchParams.set('language', language);
    const response = await referencesLoader({ request: new Request(url) } as never);
    expect(response.status).toBe(200);
    return (await response.json()) as NavReferencesResult;
  }

  return { DIR, write, nav, implementations, references };
}
