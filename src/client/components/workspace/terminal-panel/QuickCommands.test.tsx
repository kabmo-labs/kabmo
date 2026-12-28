/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { TerminalQuickActions } from '@/client/components/workspace/terminal-panel/QuickActions';
import { TerminalQuickCommandsModal } from '@/client/components/workspace/terminal-panel/QuickCommandsModal';
import {
  MAX_VISIBLE_TERMINAL_QUICK_COMMANDS,
  type QuickCommandWrite,
  type TerminalQuickCommand,
} from '@/shared/lib/workspace/terminal/quick-commands';

let container: HTMLElement | null = null;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = null;
});

afterAll(() => {
  restoreDomGlobals();
});

function click(node: Element | null | undefined) {
  node?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
}

function setInput(input: HTMLInputElement | null, value: string) {
  if (!input) throw new Error('missing input');
  input.value = value;
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
}

function submit(form: HTMLFormElement | null) {
  if (!form) throw new Error('missing form');
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
}

const commands: TerminalQuickCommand[] = [
  { id: 'qc-1', label: 'deploy', command: 'bun run build && bun run deploy' },
  { id: 'qc-2', label: '', command: 'tail -f logs/app.log' },
];

function mount(node: ComponentChild) {
  container = document.body.appendChild(document.createElement('div'));
  act(() => {
    render(node, container as HTMLElement);
  });
  return container;
}

describe('terminal quick actions strip', () => {
  test('renders presets, custom chips and manage controls', () => {
    const ran: string[] = [];
    const managed: string[] = [];
    const el = mount(
      h(TerminalQuickActions, {
        commands,
        onSelectCommand: (cmd) => ran.push(cmd),
        onManage: (mode) => managed.push(mode),
      }),
    );

    expect(el.textContent).toContain('bun build');
    expect(el.textContent).toContain('deploy');
    expect(el.textContent).toContain('Manage (2)');

    const deploy = [...el.querySelectorAll('button')].find((button) => button.textContent === 'deploy');
    act(() => click(deploy));
    expect(ran).toEqual(['bun run build && bun run deploy']);

    const add = [...el.querySelectorAll('button')].find((button) => button.textContent?.includes('Add'));
    act(() => click(add));
    const manage = [...el.querySelectorAll('button')].find((button) => button.textContent?.includes('Manage'));
    act(() => click(manage));
    expect(managed).toEqual(['add', 'list']);
  });

  test('caps visible custom chips and opens the modal from the overflow chip', () => {
    const many = Array.from({ length: MAX_VISIBLE_TERMINAL_QUICK_COMMANDS + 2 }, (_, index) => ({
      id: `qc-${index}`,
      label: `cmd${index}`,
      command: `echo ${index}`,
    }));
    const managed: string[] = [];
    const el = mount(
      h(TerminalQuickActions, {
        commands: many,
        onSelectCommand: () => {},
        onManage: (mode) => managed.push(mode),
      }),
    );

    expect(el.querySelectorAll('button[title="echo 0"]')).toHaveLength(1);
    const overflow = [...el.querySelectorAll('button')].find((button) => button.textContent === '+2 more');
    expect(overflow).toBeDefined();
    act(() => click(overflow));
    expect(managed).toEqual(['list']);
  });

  test('disabled disables running but not managing', () => {
    const ran: string[] = [];
    const managed: string[] = [];
    const el = mount(
      h(TerminalQuickActions, {
        commands,
        disabled: true,
        onSelectCommand: (cmd) => ran.push(cmd),
        onManage: (mode) => managed.push(mode),
      }),
    );
    const deploy = [...el.querySelectorAll('button')].find((button) => button.textContent === 'deploy');
    expect((deploy as HTMLButtonElement).disabled).toBe(true);
    act(() => click(deploy));
    expect(ran).toEqual([]);
    const manage = [...el.querySelectorAll('button')].find((button) => button.textContent?.includes('Manage'));
    act(() => click(manage));
    expect(managed).toEqual(['list']);
  });
});

describe('terminal quick commands modal', () => {
  test('lists presets and custom commands, filters and runs', () => {
    const ran: string[] = [];
    let closed = 0;
    const el = mount(
      h(TerminalQuickCommandsModal, {
        open: true,
        mode: 'list',
        commands,
        onRun: (cmd) => ran.push(cmd),
        onAdd: (): QuickCommandWrite => ({ ok: true, commands }),
        onUpdate: (): QuickCommandWrite => ({ ok: true, commands }),
        onRemove: () => {},
        onClose: () => { closed += 1; },
      }),
    );

    expect(el.textContent).toContain('Presets');
    expect(el.textContent).toContain('Custom (2)');
    expect(el.textContent).toContain('tail -f logs/app.log');

    const search = el.querySelector('input[aria-label="Search quick commands"]') as HTMLInputElement | null;
    act(() => setInput(search, 'deploy'));
    expect(el.textContent).toContain('deploy');
    expect(el.textContent).not.toContain('git status');

    const run = el.querySelector('button[aria-label="Run deploy"]');
    act(() => click(run));
    expect(ran).toEqual(['bun run build && bun run deploy']);
    expect(closed).toBe(1);
  });

  test('adds a command, shows validation errors and closes the form on success', () => {
    const drafts: Array<{ label: string; command: string }> = [];
    const el = mount(
      h(TerminalQuickCommandsModal, {
        open: true,
        mode: 'list',
        commands,
        onRun: () => {},
        onAdd: (draft): QuickCommandWrite => {
          drafts.push(draft);
          return draft.command.trim()
            ? { ok: true, commands: [...commands, { id: 'qc-new', ...draft }] }
            : { ok: false, error: 'Command is required.' };
        },
        onUpdate: (): QuickCommandWrite => ({ ok: true, commands }),
        onRemove: () => {},
        onClose: () => {},
      }),
    );

    const add = [...el.querySelectorAll('button')].find((button) => button.textContent?.includes('Add custom command'));
    act(() => click(add));
    const form = el.querySelector('form');
    expect(form).toBeDefined();

    act(() => submit(form));
    expect(el.textContent).toContain('Command is required.');
    expect(drafts).toEqual([{ label: '', command: '' }]);

    act(() => setInput(el.querySelector('input[aria-label="Command label"]') as HTMLInputElement | null, ' test '));
    act(() => setInput(el.querySelector('input[aria-label="Command text"]') as HTMLInputElement | null, ' bun test '));
    act(() => submit(el.querySelector('form')));
    expect(drafts.at(-1)).toEqual({ label: ' test ', command: ' bun test ' });
    expect(el.querySelector('form')).toBeNull();
  });

  test('prefills the edit form and deletes only after confirmation', () => {
    const removed: string[] = [];
    const updated: Array<[string, { label: string; command: string }]> = [];
    const el = mount(
      h(TerminalQuickCommandsModal, {
        open: true,
        mode: 'list',
        commands,
        onRun: () => {},
        onAdd: (): QuickCommandWrite => ({ ok: true, commands }),
        onUpdate: (id, draft): QuickCommandWrite => {
          updated.push([id, draft]);
          return { ok: true, commands };
        },
        onRemove: (id) => removed.push(id),
        onClose: () => {},
      }),
    );

    act(() => click(el.querySelector('button[aria-label="Edit deploy"]')));
    expect((el.querySelector('input[aria-label="Command label"]') as HTMLInputElement).value).toBe('deploy');
    act(() => setInput(el.querySelector('input[aria-label="Command text"]') as HTMLInputElement | null, 'bun test'));
    act(() => submit(el.querySelector('form')));
    expect(updated).toEqual([['qc-1', { label: 'deploy', command: 'bun test' }]]);

    act(() => click(el.querySelector('button[aria-label="Delete deploy"]')));
    expect(removed).toEqual([]);
    const confirm = [...el.querySelectorAll('button')].find((button) => button.textContent === 'Delete');
    act(() => click(confirm));
    expect(removed).toEqual(['qc-1']);
  });

  test('opens directly in add mode and disables Run while the shell is down', () => {
    const el = mount(
      h(TerminalQuickCommandsModal, {
        open: true,
        mode: 'add',
        commands: [],
        disabled: true,
        onRun: () => {},
        onAdd: (): QuickCommandWrite => ({ ok: true, commands: [] }),
        onUpdate: (): QuickCommandWrite => ({ ok: true, commands: [] }),
        onRemove: () => {},
        onClose: () => {},
      }),
    );

    expect(el.querySelector('form')).not.toBeNull();
    expect(el.textContent).toContain('No custom commands yet');
    const presetRun = el.querySelector('button[aria-label="Run bun build"]') as HTMLButtonElement | null;
    expect(presetRun?.disabled).toBe(true);
  });
});
