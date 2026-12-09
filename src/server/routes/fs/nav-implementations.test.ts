import { describe, expect, test } from 'bun:test';
import path from 'path';
import { navLoader } from '@/server/routes/fs/nav';
import { positionOf, useNavFixtures } from '@/server/routes/fs/nav.test-util';
import type { NavSymbolResult } from '@/shared/lib/code/nav/types';

const { DIR, implementations, write } = useNavFixtures('impl');

describe('GET /api/fs/nav/implementations', () => {
  test('java finds an implementing class on its declaration line', async () => {
    write('impl/java/src/Handler.java', 'package a;\n\npublic interface Handler\n{\n    void run();\n}\n');
    write(
      'impl/java/src/ServiceImpl.java',
      'package a;\n\npublic class ServiceImpl implements Handler\n{\n    public void run() {}\n}\n',
    );
    const result = await implementations('impl/java', 'java', 'Handler');
    expect(result.supported).toBe(true);
    expect(result.locations.map((entry) => `${entry.path}:${entry.line}`)).toContain('src/ServiceImpl.java:3');
  });

  test('an interface method names its enclosing type, and its implementation is the same method', async () => {
    const handler = 'package a;\n\npublic interface Handler\n{\n    void run();\n}\n';
    const implementation = [
      'package a;',
      '',
      'public class ServiceImpl implements Handler',
      '{',
      '    public void run() {}',
      '}',
    ].join('\n');
    write('method/java/src/Handler.java', handler);
    write('method/java/src/ServiceImpl.java', implementation);

    const position = positionOf(handler, 'run');
    const url = new URL('http://localhost/api/fs/nav');
    url.searchParams.set('root', path.join(DIR, 'method/java'));
    url.searchParams.set('path', 'src/Handler.java');
    url.searchParams.set('line', String(position.line));
    url.searchParams.set('column', String(position.column));
    const navResult = (await (await navLoader({ request: new Request(url) } as never)).json()) as NavSymbolResult;
    expect(navResult.kind).toBe('method');
    expect(navResult.enclosing).toBe('Handler');

    const found = await implementations('method/java', 'java', 'Handler', 'run');
    expect(found.locations.map((entry) => `${entry.path}:${entry.line}`)).toContain('src/ServiceImpl.java:5');
  });

  test('the second name in an implements list is found too', async () => {
    write('impl/java/src/A.java', 'package a;\npublic interface A {}\n');
    write('impl/java/src/Target.java', 'package a;\npublic interface Target {}\n');
    write('impl/java/src/C.java', 'package a;\npublic class C implements A, Target {}\n');
    const result = await implementations('impl/java', 'java', 'Target');
    expect(result.supported).toBe(true);
    expect(result.locations.map((entry) => `${entry.path}:${entry.line}`)).toContain('src/C.java:2');
  });

  test('python finds a subclass header', async () => {
    write('impl/python/base.py', 'class Base:\n    pass\n');
    write('impl/python/child.py', 'from base import Base\n\nclass Child(Base):\n    pass\n');
    const result = await implementations('impl/python', 'python', 'Base');
    expect(result.supported).toBe(true);
    expect(result.locations.map((entry) => entry.path)).toContain('child.py');
  });

  test('rust finds an impl block', async () => {
    write('impl/rust/src/lib.rs', 'pub trait Handler {\n    fn run(&self);\n}\n');
    write('impl/rust/src/service.rs', 'use crate::Handler;\n\npub struct Service;\n\nimpl Handler for Service {\n    fn run(&self) {}\n}\n');
    const result = await implementations('impl/rust', 'rust', 'Handler');
    expect(result.supported).toBe(true);
    expect(result.locations.map((entry) => entry.path)).toContain('src/service.rs');
  });

  test('typescript finds a class that implements an interface', async () => {
    write('impl/ts/handler.ts', 'export interface Handler {\n  run(): void;\n}\n');
    write('impl/ts/service.ts', "import type { Handler } from './handler';\n\nexport class Service implements Handler {\n  run() {}\n}\n");
    const result = await implementations('impl/ts', 'typescript', 'Handler');
    expect(result.supported).toBe(true);
    expect(result.locations.map((entry) => `${entry.path}:${entry.line}`)).toContain('service.ts:3');
  });

  test('php finds a class that implements an interface', async () => {
    write('impl/php/Handler.php', '<?php\ninterface Handler\n{\n    public function run(): void;\n}\n');
    write(
      'impl/php/Service.php',
      '<?php\nclass Service implements Handler\n{\n    public function run(): void {}\n}\n',
    );
    const result = await implementations('impl/php', 'php', 'Handler');
    expect(result.supported).toBe(true);
    expect(result.locations.map((entry) => entry.path)).toContain('Service.php');
  });

  test('go is answered unsupported, not guessed', async () => {
    const result = await implementations('impl/go', 'go', 'Handler');
    expect(result).toEqual({ supported: false, locations: [] });
  });
});
