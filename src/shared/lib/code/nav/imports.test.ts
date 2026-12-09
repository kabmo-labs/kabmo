import { describe, expect, test } from 'bun:test';
import { parseImports } from '@/shared/lib/code/nav/imports';

const locals = (language: string, text: string) =>
  parseImports(language, text).map((entry) => `${entry.local}<-${entry.specifier}${entry.wildcard ? '*' : ''}`);

describe('typescript imports', () => {
  test('default, named, alias, namespace and require', () => {
    const text = [
      `import Default from './default';`,
      `import { a, b as c, type D } from './named';`,
      `import * as ns from './ns';`,
      `import './side-effect';`,
      `const { x, y: z } = require('./cjs');`,
    ].join('\n');
    expect(locals('typescript', text)).toEqual([
      'Default<-./default',
      'a<-./named',
      'c<-./named',
      'D<-./named',
      'ns<-./ns',
      'x<-./cjs',
      'z<-./cjs',
    ]);
  });
});

describe('python imports', () => {
  test('from, plain import and a parenthesised list', () => {
    const text = [
      'from app.models import User, load as load_user',
      'import os.path',
      'from . import sibling',
      'from ..pkg import (one,',
      '    two as second)',
    ].join('\n');
    expect(locals('python', text)).toEqual([
      'User<-app.models',
      'load_user<-app.models',
      'os<-os.path',
      'sibling<-.',
      'one<-..pkg',
      'second<-..pkg',
    ]);
  });
});

describe('go imports', () => {
  test('a block, a single import and aliases', () => {
    const text = [
      'package service',
      '',
      'import (',
      '\t"example.com/app/models"',
      '\tm "example.com/app/money"',
      '\t_ "example.com/app/side"',
      ')',
      'import "fmt"',
    ].join('\n');
    expect(locals('go', text)).toEqual(['models<-example.com/app/models', 'm<-example.com/app/money', 'fmt<-fmt']);
  });
});

describe('java imports', () => {
  test('a class, a static member and a wildcard', () => {
    const text = ['import com.example.models.User;', 'import static com.example.Util.log;', 'import java.util.*;'].join('\n');
    expect(locals('java', text)).toEqual(['User<-com.example.models.User', 'log<-com.example.Util', '*<-java.util*']);
  });
});

describe('php imports', () => {
  test('use, alias, function and a group', () => {
    const text = [
      '<?php',
      'use App\\Models\\User;',
      'use App\\Support\\Helper as H;',
      'use function App\\Support\\log_it;',
      'use App\\Contracts\\{A, B as Bee};',
    ].join('\n');
    expect(locals('php', text)).toEqual([
      'User<-App\\Models\\User',
      'H<-App\\Support\\Helper',
      'log_it<-App\\Support\\log_it',
      'A<-App\\Contracts\\A',
      'Bee<-App\\Contracts\\B',
    ]);
  });
});

describe('rust imports', () => {
  test('crate paths, aliases, groups and globs', () => {
    const text = [
      'use crate::models::User;',
      'use crate::net::Client as Http;',
      'use crate::store::{A, B as Bee};',
      'use crate::prelude::*;',
    ].join('\n');
    expect(locals('rust', text)).toEqual([
      'User<-crate::models::User',
      'Http<-crate::net::Client',
      'A<-crate::store::A',
      'Bee<-crate::store::B',
      '*<-crate::prelude*',
    ]);
  });
});
