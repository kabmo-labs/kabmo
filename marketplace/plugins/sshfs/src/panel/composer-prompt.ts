/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * "Ask agent": put a remote file's coordinates into the composer as a prompt.
 *
 * The file's CONTENT does not travel — the agent has `sshfs_read` and reads the
 * file itself, so a 3 MiB config does not become 3 MiB of chat text, and the
 * agent sees the current bytes rather than a stale copy.
 *
 * The mount and path are JSON-quoted: a name with a quote or a path with a
 * backslash must not produce a prompt the agent misreads as different
 * arguments.
 */

import type { ComposerHandle } from '@kabmo-labs/kabmo-ui';

export function remoteFilePrompt(mount: string, path: string): string {
  return (
    `Use the sshfs_read tool with mount ${JSON.stringify(mount)} and path ${JSON.stringify(path)} ` +
    'to read this remote file, then explain it.'
  );
}

/** Insert at the caret, leaving one space against existing text; focus the box. */
export function askAgent(composer: ComposerHandle, mount: string, path: string): void {
  const prompt = remoteFilePrompt(mount, path);
  const needsSpace = composer.text !== '' && !/\s$/.test(composer.text);
  composer.insert(`${needsSpace ? ' ' : ''}${prompt} `);
  composer.focus();
}
