/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * State and mutations behind the saved-accounts panel, in their own hook so
 * the panel file stays markup.
 *
 * One `busy` key serialises every mutation. The server writes the harness's
 * selected account, so two overlapping requests would otherwise race on which
 * one wins, and a probe could read a home that is already being replaced.
 */

import { useState } from 'preact/hooks';
import type { AccountMutationResult } from '@/client/hooks/models/harness-accounts';
import type { HarnessAccountView } from '@kabmo-labs/kabmo-harness/accounts';

export interface HarnessAccountsPanelOptions {
  onCreate: (label: string) => Promise<AccountMutationResult>;
  onSelect: (accountId: string | null) => Promise<AccountMutationResult>;
  onRename: (accountId: string, label: string) => Promise<AccountMutationResult>;
  onVerify: (accountId: string) => Promise<AccountMutationResult>;
  /** Probe the now-active account so its models are ready without a second click. */
  onProbe?: () => Promise<string | null>;
}

export interface HarnessAccountsPanelController {
  label: string;
  setLabel: (value: string) => void;
  busy: string | null;
  problem: string | null;
  setProblem: (value: string | null) => void;
  notice: string | null;
  setNotice: (value: string | null) => void;
  expanded: string | null;
  editing: string | null;
  setEditing: (value: string | null) => void;
  draft: string;
  setDraft: (value: string) => void;
  confirmRemove: string | null;
  setConfirmRemove: (value: string | null) => void;
  loginId: string | null;
  setLoginId: (value: string | null) => void;
  run: (key: string, action: () => Promise<AccountMutationResult>) => Promise<AccountMutationResult>;
  add: () => Promise<void>;
  verify: (account: HarnessAccountView) => Promise<void>;
  useAccount: (account: HarnessAccountView) => Promise<void>;
  useSystemDefault: () => Promise<void>;
  finishSignIn: (account: HarnessAccountView) => Promise<void>;
  saveName: (id: string) => Promise<void>;
}

export function useHarnessAccountsPanel({
  onCreate, onSelect, onRename, onVerify, onProbe,
}: HarnessAccountsPanelOptions): HarnessAccountsPanelController {
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [loginId, setLoginId] = useState<string | null>(null);

  /** One place folds a refusal or a success into the panel's visible state. */
  const run = async (key: string, action: () => Promise<AccountMutationResult>) => {
    setBusy(key);
    setProblem(null);
    setNotice(null);
    try {
      const result = await action();
      setProblem(result.error);
      if (!result.error && result.createdId) setExpanded(result.createdId);
      if (!result.error && result.detail && result.signedIn !== false) setNotice(result.detail);
      return result;
    } finally {
      setBusy(null);
    }
  };

  const add = async () => {
    if (busy) return;
    const result = await run('create', () => onCreate(label));
    if (!result.error) setLabel('');
  };

  const verify = async (account: HarnessAccountView) => {
    const result = await run(`verify:${account.id}`, () => onVerify(account.id));
    if (!result.error && result.signedIn === false) setExpanded(account.id);
  };

  /** Probe after a switch, so "Use" leaves the account ready to chat. */
  const probeNow = async (key: string): Promise<void> => {
    if (!onProbe) return;
    setBusy(key);
    try {
      const failure = await onProbe();
      if (failure) setProblem(`The account is active, but the agent check failed: ${failure}`);
    } finally {
      setBusy(null);
    }
  };

  /** Select the account, and open its sign-in terminal if it has no login yet. */
  const useAccount = async (account: HarnessAccountView) => {
    const result = await run(`select:${account.id}`, () => onSelect(account.id));
    if (result.error) return;
    if (!account.signedIn) {
      setLoginId(account.id);
      return;
    }
    await probeNow(`probe:${account.id}`);
  };

  const useSystemDefault = async () => {
    const result = await run('select:default', () => onSelect(null));
    if (!result.error) await probeNow('probe:default');
  };

  /** The PTY exits when the sign-in command returns; Verify reads its result. */
  const finishSignIn = async (account: HarnessAccountView) => {
    setLoginId(null);
    const result = await run(`verify:${account.id}`, () => onVerify(account.id));
    if (!result.error && result.signedIn === false) setExpanded(account.id);
    if (!result.error && result.signedIn) await probeNow(`probe:${account.id}`);
  };

  const saveName = async (id: string) => {
    if (busy) return;
    const result = await run(`rename:${id}`, () => onRename(id, draft));
    if (!result.error) setEditing(null);
  };

  return {
    label, setLabel, busy, problem, setProblem, notice, setNotice,
    expanded, editing, setEditing, draft, setDraft,
    confirmRemove, setConfirmRemove, loginId, setLoginId,
    run, add, verify, useAccount, useSystemDefault, finishSignIn, saveName,
  };
}
