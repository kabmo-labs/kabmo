/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Add or edit one mount.
 *
 * The password field is WRITE-ONLY by contract: the server never returns a
 * stored password, so the form shows that one exists and an untouched field
 * keeps it. A save with a typed password writes it through `secrets_set` after
 * the mount itself is stored, because the secret is keyed by the mount's name.
 */

import { useEffect, useState } from 'preact/hooks';
import { AlertDialog, Button, Drawer, TextField } from '@kabmo-labs/kabmo-ui/components';
import { parseConfig, type ConfigView, type SshFsConfig } from '../protocol';
import type { MountsHandle } from './use-mounts';

export interface ConfigDrawerProps {
  open: boolean;
  view: ConfigView | null;
  mounts: MountsHandle;
  onClose: () => void;
  onSaved: (name: string) => void;
  onDeleted: (name: string) => void;
}

interface FormState {
  name: string;
  group: string;
  host: string;
  user: string;
  port: string;
  root: string;
  keyPath: string;
  password: string;
}

const EMPTY: FormState = { name: '', group: '', host: '', user: '', port: '', root: '/', keyPath: '', password: '' };

function formOf(view: ConfigView | null): FormState {
  if (!view) return { ...EMPTY };
  return {
    name: view.name,
    group: view.group ?? '',
    host: view.host,
    user: view.user ?? '',
    port: view.port ? String(view.port) : '',
    root: view.root ?? '/',
    keyPath: view.keyPath ?? '',
    password: '',
  };
}

function configOf(form: FormState): unknown {
  const port = form.port.trim() === '' ? undefined : Number(form.port);
  return {
    name: form.name,
    host: form.host,
    ...(form.group.trim() ? { group: form.group } : {}),
    ...(form.user.trim() ? { user: form.user } : {}),
    ...(port !== undefined ? { port } : {}),
    ...(form.root.trim() ? { root: form.root } : {}),
    ...(form.keyPath.trim() ? { keyPath: form.keyPath } : {}),
  };
}

export function ConfigDrawer(props: ConfigDrawerProps) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!props.open) return;
    setForm(formOf(props.view));
    setError(null);
    setTestResult(null);
    setPending(false);
    setConfirmDelete(false);
  }, [props.open, props.view]);

  const update = (key: keyof FormState) => (value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setTestResult(null);
  };

  const parsed = parseConfig(configOf(form));

  const runTest = async () => {
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setPending(true);
    const result = await props.mounts.test(
      parsed.value,
      form.password !== '' ? form.password : props.view ? undefined : null,
    );
    setPending(false);
    if (result.ok) setTestResult(`Connected in ${result.latencyMs} ms`);
    else setError(result.error);
  };

  const save = async () => {
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setPending(true);
    const next = props.mounts.configs.filter((entry) => entry.name !== (props.view?.name ?? parsed.value.name));
    const view: ConfigView = {
      ...(parsed.value as SshFsConfig),
      connected: false,
      hasPassword: form.password !== '' ? true : (props.view?.hasPassword ?? false),
    };
    const saveError = await props.mounts.save([...next, view]);
    if (saveError !== null) {
      setPending(false);
      setError(saveError);
      return;
    }
    if (form.password !== '') {
      const secretError = await props.mounts.setPassword(parsed.value.name, form.password);
      if (secretError !== null) {
        setPending(false);
        setError(secretError);
        return;
      }
    }
    setPending(false);
    props.onSaved(parsed.value.name);
  };

  const remove = async () => {
    if (!props.view) return;
    setPending(true);
    const next = props.mounts.configs.filter((entry) => entry.name !== props.view?.name);
    const saveError = await props.mounts.save(next);
    setPending(false);
    setConfirmDelete(false);
    if (saveError !== null) {
      setError(saveError);
      return;
    }
    props.onDeleted(props.view.name);
  };

  return (
    <>
      <Drawer
        open={props.open}
        title={props.view ? `Edit ${props.view.name}` : 'Add mount'}
        onClose={props.onClose}
        widthClass="w-[26rem]"
        footer={
          <>
            <Button variant="primary" onClick={() => void save()} disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
            <Button onClick={() => void runTest()} disabled={pending}>
              Test
            </Button>
            {props.view ? (
              <Button variant="danger" className="ml-auto" onClick={() => setConfirmDelete(true)} disabled={pending}>
                Delete
              </Button>
            ) : null}
          </>
        }
      >
        <div class="flex flex-col gap-3 p-4">
          <TextField label="Name" value={form.name} onInput={update('name')} placeholder="prod" />
          <TextField label="Group" value={form.group} onInput={update('group')} placeholder="Default" />
          <TextField label="Host" value={form.host} onInput={update('host')} placeholder="10.0.0.5" />
          <TextField label="User" value={form.user} onInput={update('user')} placeholder="deploy" />
          <TextField label="Port" value={form.port} onInput={update('port')} placeholder="22" />
          <TextField
            label="Root"
            value={form.root}
            onInput={update('root')}
            placeholder="/srv/app"
            hint="Absolute, or ~/… resolved on the remote host. Every browser path is relative to it."
          />
          <TextField
            label="Private key path"
            value={form.keyPath}
            onInput={update('keyPath')}
            placeholder="~/.ssh/id_ed25519"
            hint="Optional. Used before the password, then ssh-agent."
          />
          <TextField
            label="Password"
            type="password"
            value={form.password}
            onInput={update('password')}
            placeholder={props.view?.hasPassword ? 'stored — leave blank to keep' : 'optional'}
          />
          {testResult ? <span class="text-[11px] text-success-text">{testResult}</span> : null}
          {error ? <span class="text-[11px] text-error-text">{error}</span> : null}
          {!parsed.ok && form.host !== '' ? <span class="text-[11px] text-ink/50">{parsed.error}</span> : null}
        </div>
      </Drawer>

      <AlertDialog
        open={confirmDelete}
        title={`Delete ${props.view?.name ?? 'mount'}?`}
        message="The saved password and the mount's place in the list are removed. Files on the server are untouched."
        confirmLabel="Delete"
        danger
        pending={pending}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
