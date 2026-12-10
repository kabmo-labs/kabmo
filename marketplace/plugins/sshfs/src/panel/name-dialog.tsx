/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One small name prompt: a new folder, or a rename.
 *
 * A native `prompt()` is not a dialog: it cannot be styled, it blocks the page,
 * and it is absent in some shells. This is the kit's dialog with one field.
 */

import { useEffect, useState } from 'preact/hooks';
import { Button, Dialog } from '@kabmo-labs/kabmo-ui/components';
import { TextField } from '@kabmo-labs/kabmo-ui/components';

export interface NameDialogProps {
  open: boolean;
  title: string;
  label: string;
  initial: string;
  confirmLabel: string;
  pending?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}

export function NameDialog(props: NameDialogProps) {
  const [value, setValue] = useState(props.initial);

  useEffect(() => {
    if (props.open) setValue(props.initial);
  }, [props.open, props.initial]);

  if (!props.open) return null;

  return (
    <Dialog
      title={props.title}
      onClose={props.onCancel}
      form={{
        onSubmit: (event) => {
          event.preventDefault();
          if (value.trim() !== '') props.onConfirm(value.trim());
        },
      }}
      footer={
        <>
          <Button onClick={props.onCancel}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={props.pending || value.trim() === ''}>
            {props.pending ? 'Working…' : props.confirmLabel}
          </Button>
        </>
      }
      maxWidthClass="max-w-sm"
    >
      <div class="flex flex-col gap-2 p-4">
        <TextField label={props.label} value={value} onInput={setValue} />
        {props.error ? <span class="text-[11px] text-error-text">{props.error}</span> : null}
      </div>
    </Dialog>
  );
}
