/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Export one install's mounts, secrets included, as a JSON file.
 *
 * The warning is part of the feature, not decoration: the file contains
 * passwords and passphrases in plaintext, because that is what makes it
 * importable on another machine. Saying so before the download is the only
 * place a reader can still change their mind.
 */

import { useState } from 'preact/hooks';
import { AlertDialog } from '@kabmo-labs/kabmo-ui/components';
import type { MountsHandle } from './use-mounts';

export interface ConfigExportProps {
  mounts: MountsHandle;
  open: boolean;
  onClose: () => void;
  onError: (message: string) => void;
}

function downloadText(name: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function ConfigExportDialog(props: ConfigExportProps) {
  const [pending, setPending] = useState(false);

  const run = async () => {
    setPending(true);
    const result = await props.mounts.exportConfigs();
    setPending(false);
    props.onClose();
    if (!result.ok) {
      props.onError(result.error);
      return;
    }
    downloadText('sshfs-connections.json', result.json);
  };

  return (
    <AlertDialog
      open={props.open}
      title="Export mounts?"
      message="The file contains every mount and its saved password or key passphrase in PLAINTEXT. Treat it as a credentials file and delete it when done."
      confirmLabel="Export"
      pending={pending}
      onConfirm={() => void run()}
      onCancel={props.onClose}
    />
  );
}
