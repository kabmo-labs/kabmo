import { describe, expect, test } from 'bun:test';
import path from 'path';
import { navLoader } from '@/server/routes/fs/nav';
import { useNavFixtures } from '@/server/routes/fs/nav.test-util';

const { DIR, nav, write } = useNavFixtures('nav');

describe('GET /api/fs/nav', () => {
  test('typescript resolves an imported name to its declaration', async () => {
    const models = 'export class User {}\nexport function load() {}\n';
    const service = "import { User } from './models';\nexport function run(user: User) {\n  return user;\n}\n";
    write('ts/src/app/models.ts', models);
    write('ts/src/app/service.ts', service);

    const result = await nav('ts', 'src/app/service.ts', service, 'User', 1);
    expect(result?.identifier).toBe('User');
    expect(result?.definitions).toEqual([{ path: 'src/app/models.ts', line: 1, column: 14, length: 4, kind: 'class' }]);
    expect(result?.module).toEqual({ specifier: './models', path: 'src/app/models.ts' });
    expect(result?.kind).toBe('class');
  });

  test('python resolves a from-import through the src layout', async () => {
    const models = 'class User:\n    pass\n';
    const service = 'from app.models import User\n\nclass Service:\n    def run(self, user: User):\n        pass\n';
    write('py/src/app/__init__.py', '');
    write('py/src/app/models.py', models);
    write('py/src/app/service.py', service);

    const result = await nav('py', 'src/app/service.py', service, 'User', 1);
    expect(result?.definitions.map((entry) => `${entry.path}:${entry.line}`)).toContain('src/app/models.py:1');
    expect(result?.module?.specifier).toBe('app.models');
    expect(result?.module?.path).toBe('src/app/models.py');
  });

  test('go resolves a module import to its package directory', async () => {
    const user = 'package models\n\ntype User struct {\n  Name string\n}\n';
    const service = 'package service\n\nimport "example.com/app/models"\n\nfunc Run(u *models.User) string { return u.Name }\n';
    write('go/go.mod', 'module example.com/app\n\ngo 1.22\n');
    write('go/models/user.go', user);
    write('go/service/service.go', service);

    const result = await nav('go', 'service/service.go', service, 'User', 0);
    expect(result?.definitions.map((entry) => `${entry.path}:${entry.line}`)).toContain('models/user.go:3');
    // A package is a directory; the module row opens its first file.
    expect(result?.module).toEqual({ specifier: 'example.com/app/models', path: 'models/user.go' });
  });

  test('java resolves an import below src/main/java', async () => {
    const user = 'package com.example.models;\n\npublic class User {}\n';
    const service = [
      'package com.example.app;',
      '',
      'import com.example.models.User;',
      '',
      'public class Service',
      '{',
      '    public void run(User user) {}',
      '}',
    ].join('\n');
    write('java/src/main/java/com/example/models/User.java', user);
    write('java/src/main/java/com/example/app/Service.java', service);

    const result = await nav('java', 'src/main/java/com/example/app/Service.java', service, 'User', 1);
    expect(result?.definitions.map((entry) => `${entry.path}:${entry.line}`)).toContain(
      'src/main/java/com/example/models/User.java:3',
    );
    expect(result?.module?.path).toBe('src/main/java/com/example/models/User.java');
  });

  test('php resolves a use through composer psr-4', async () => {
    const user = '<?php\nnamespace App\\Models;\n\nclass User\n{\n}\n';
    const service = [
      '<?php',
      'namespace App\\Service;',
      '',
      'use App\\Models\\User;',
      '',
      'class Service',
      '{',
      '    public function run(User $user): void {}',
      '}',
    ].join('\n');
    write('php/composer.json', JSON.stringify({ autoload: { 'psr-4': { 'App\\': 'src/' } } }));
    write('php/src/Models/User.php', user);
    write('php/src/Service/Service.php', service);

    const result = await nav('php', 'src/Service/Service.php', service, 'User', 1);
    expect(result?.definitions.map((entry) => `${entry.path}:${entry.line}`)).toContain('src/Models/User.php:4');
    expect(result?.module?.path).toBe('src/Models/User.php');
  });

  test('rust resolves a crate path', async () => {
    const models = 'pub struct User {\n    pub name: String,\n}\n';
    const service = 'use crate::models::User;\n\npub struct Service;\n';
    write('rust/Cargo.toml', '[package]\nname = "app"\nversion = "0.1.0"\n');
    write('rust/src/models.rs', models);
    write('rust/src/service.rs', service);

    const result = await nav('rust', 'src/service.rs', service, 'User', 0);
    expect(result?.definitions.map((entry) => `${entry.path}:${entry.line}`)).toContain('src/models.rs:1');
    expect(result?.module?.path).toBe('src/models.rs');
  });

  test('a re-export barrel is followed to the declaring module', async () => {
    write('barrel/ts/src/host/provider.tsx', 'export function PanelHostProvider() {\n  return null;\n}\n');
    write('barrel/ts/src/host/index.ts', "export { PanelHostProvider } from './provider';\n");
    write('barrel/ts/src/index.ts', "export * from './host';\n");
    const usage = "import { PanelHostProvider } from './index';\n\nPanelHostProvider();\n";
    write('barrel/ts/src/app.tsx', usage);

    const result = await nav('barrel/ts', 'src/app.tsx', usage, 'PanelHostProvider', 1);
    expect(result?.definitions.map((entry) => `${entry.path}:${entry.line}`)).toEqual(['src/host/provider.tsx:1']);
  });

  test('a member of a hook result resolves through the receiver\'s type', async () => {
    const types = 'export interface EditorResult {\n  onChange: (next: string) => void;\n  content: string;\n}\n';
    const usage = [
      "import type { EditorResult } from './types';",
      '',
      'export function Document({ editor }: { editor: EditorResult }) {',
      '  return editor.onChange;',
      '}',
    ].join('\n');
    write('member/ts/src/types.ts', types);
    write('member/ts/src/document.ts', usage);

    const result = await nav('member/ts', 'src/document.ts', usage, 'onChange', 0);
    expect(result?.definitions).toEqual([{ path: 'src/types.ts', line: 2, column: 3, length: 8, kind: 'method' }]);
  });

  test('a member of a factory result resolves through the factory\'s module', async () => {
    const hook = 'export interface ScrollBinding {\n  onScroll: () => void;\n}\nexport function useScroll(): ScrollBinding {\n  return { onScroll: () => undefined };\n}\n';
    const usage = [
      "import { useScroll } from './scroll';",
      '',
      'export function Pane() {',
      '  const scroll = useScroll();',
      '  return scroll.onScroll;',
      '}',
    ].join('\n');
    write('member/ts/src/scroll.ts', hook);
    write('member/ts/src/pane.ts', usage);

    const result = await nav('member/ts', 'src/pane.ts', usage, 'onScroll', 0);
    expect(result?.definitions.map((entry) => `${entry.path}:${entry.line}`)).toEqual(['src/scroll.ts:2']);
  });

  test('a JSX prop name resolves to the component\'s props interface', async () => {
    const panel = [
      'export interface PanelProps {',
      '  onScroll: () => void;',
      '}',
      'export function Panel(_props: PanelProps) {',
      '  return null;',
      '}',
    ].join('\n');
    const usage = [
      "import { Panel } from './panel';",
      '',
      'export function Host() {',
      '  return <Panel onScroll={() => undefined} />;',
      '}',
    ].join('\n');
    write('jsx/src/panel.tsx', panel);
    write('jsx/src/host.tsx', usage);

    const result = await nav('jsx', 'src/host.tsx', usage, 'onScroll', 0);
    expect(result?.definitions).toEqual([{ path: 'src/panel.tsx', line: 2, column: 3, length: 8, kind: 'method' }]);
  });

  test('an inline destructured prop resolves to the component parameter', async () => {
    const panel = 'export function Panel({ onOpen }: { onOpen: () => void }) {\n  return null;\n}\n';
    const usage = [
      "import { Panel } from './panel';",
      '',
      'export function Host() {',
      '  return <Panel onOpen={() => undefined} />;',
      '}',
    ].join('\n');
    write('jsx2/src/panel.tsx', panel);
    write('jsx2/src/host.tsx', usage);

    const result = await nav('jsx2', 'src/host.tsx', usage, 'onOpen', 0);
    expect(result?.definitions).toEqual([{ path: 'src/panel.tsx', line: 1, column: 25, length: 6, kind: 'variable' }]);
  });

  test('a type import inside a multi-line list is not a definition', async () => {
    const types = 'export interface Thing {\n  value: string;\n}\n';
    const usage = [
      'import {',
      '  type Thing,',
      "} from './types';",
      '',
      'export const held: Thing = { value: "x" };',
    ].join('\n');
    write('imports/ts/src/types.ts', types);
    write('imports/ts/src/usage.ts', usage);

    const result = await nav('imports/ts', 'src/usage.ts', usage, 'Thing', 1);
    expect(result?.definitions).toEqual([{ path: 'src/types.ts', line: 1, column: 18, length: 5, kind: 'interface' }]);
    expect(result?.kind).toBe('interface');
  });

  test('a Java wildcard import resolves an unqualified type', async () => {
    const thing = 'package a.model;\npublic class Thing {\n    private int clientId;\n}\n';
    const other = 'package a.model;\npublic class Other {\n    private int clientId;\n}\n';
    const repo = [
      'package a.app;',
      'import a.model.*;',
      'public class Repo {',
      '    void first() {',
      '        Thing s = new Thing();',
      '        s.getClientId();',
      '    }',
      '    void second() {',
      '        Other s = new Other();',
      '    }',
      '}',
    ].join('\n');
    write('wild/java/src/main/java/a/model/Thing.java', thing);
    write('wild/java/src/main/java/a/model/Other.java', other);
    write('wild/java/src/main/java/a/app/Repo.java', repo);

    const type = await nav('wild/java', 'src/main/java/a/app/Repo.java', repo, 'Thing', 0);
    expect(type?.definitions).toEqual([{ path: 'src/main/java/a/model/Thing.java', line: 2, column: 14, length: 5, kind: 'class' }]);

    const getter = await nav('wild/java', 'src/main/java/a/app/Repo.java', repo, 'getClientId', 0);
    // The `Other s` declared BELOW the click is another scope; it must not be
    // offered as a second answer.
    expect(getter?.definitions).toEqual([
      { path: 'src/main/java/a/model/Thing.java', line: 3, column: 17, length: 8, kind: 'variable' },
    ]);
  });

  test('a click inside a string or comment opens nothing', async () => {
    const models = 'export class User {}\n';
    const service = "const label = 'User';\n// User\n";
    write('ts/src/app/models.ts', models);
    write('ts/src/app/service.ts', service);

    expect(await nav('ts', 'src/app/service.ts', service, 'User', 0)).toBeNull();
    expect(await nav('ts', 'src/app/service.ts', service, 'User', 1)).toBeNull();
  });

  test('a path outside the workspace is refused', async () => {
    const url = new URL('http://localhost/api/fs/nav');
    url.searchParams.set('root', path.join(DIR, 'ts'));
    url.searchParams.set('path', '../secret.ts');
    url.searchParams.set('line', '1');
    url.searchParams.set('column', '1');
    const response = await navLoader({ request: new Request(url) } as never);
    expect(response.status).toBe(400);
  });
});
