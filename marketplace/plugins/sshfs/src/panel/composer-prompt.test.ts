/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The prompt an agent receives, and the insertion into a non-empty composer.
 *
 * The escaping and the spacing are the two things a reader would not notice
 * until an agent called the wrong file: a name with a quote, and two prompts
 * glued together because the caret sat after a word.
 */

import { describe, expect, test } from 'bun:test';

import { askAgent, remoteFilePrompt } from './composer-prompt';
import type { ComposerHandle } from '@kabmo-labs/kabmo-ui';

function composer(text: string) {
  const calls = { inserted: '', focused: 0 };
  const handle = {
    text,
    isEmpty: text === '',
    isSubmitting: false,
    scope: { kind: 'new', sessionId: null },
    set: () => undefined,
    insert: (value: string) => {
      calls.inserted += value;
    },
    focus: () => {
      calls.focused += 1;
    },
  } as unknown as ComposerHandle;
  return { handle, calls };
}

describe('remoteFilePrompt', () => {
  test('names the tool and both arguments', () => {
    const prompt = remoteFilePrompt('prod', 'src/app.ts');
    expect(prompt).toContain('sshfs_read');
    expect(prompt).toContain('"prod"');
    expect(prompt).toContain('"src/app.ts"');
  });

  test('quotes a name and a path that would otherwise break the sentence', () => {
    const prompt = remoteFilePrompt('prod "east"', 'src\\a.ts');
    expect(prompt).toContain('"prod \\"east\\""');
    expect(prompt).toContain('"src\\\\a.ts"');
  });
});

describe('askAgent', () => {
  test('inserts into an empty composer without a leading space and focuses it', () => {
    const { handle, calls } = composer('');
    askAgent(handle, 'prod', 'README.md');
    expect(calls.inserted.startsWith('Use ')).toBe(true);
    expect(calls.focused).toBe(1);
  });

  test('separates itself from existing text', () => {
    const { handle, calls } = composer('Explain this:');
    askAgent(handle, 'prod', 'a.txt');
    expect(calls.inserted.startsWith(' Use ')).toBe(true);
  });

  test('does not add a second space after whitespace', () => {
    const { handle, calls } = composer('Explain this: ');
    askAgent(handle, 'prod', 'a.txt');
    expect(calls.inserted.startsWith('Use ')).toBe(true);
  });
});
