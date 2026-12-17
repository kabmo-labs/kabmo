/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The rendering harness the `tui` style's specs share.
 *
 * `Tui.test.tsx` pins the LINE the style draws; `Tui.toggle.test.tsx` pins what
 * the head does when clicked. Both need the same fixtures, the same DOM and the
 * same lookups, and a second copy of them would drift — so they live here,
 * following `panels/wait-test-util.ts`.
 */

import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ToolCallingSection } from '@/client/components/workspace/chat-timeline/ToolCallingSection';
import { SessionStateProvider } from '@/client/components/common/session-state-provider';
import { forgetSession } from '@/shared/lib/workspace/session-state/store';
import { primeKabmoSettings } from '@/shared/lib/settings/client';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';

let container: HTMLElement;

export function installTuiDom(): void {
  installDomGlobals(new Window({ url: 'http://localhost' }));
}

export function restoreTuiDom(): void {
  restoreDomGlobals();
}

export function beginTuiCase(): void {
  forgetSession('spec-tui');
  primeKabmoSettings({ kabmo_settings: { toolRenderStyle: 'tui' } });
  container = document.createElement('div');
  document.body.appendChild(container);
}

export function endTuiCase(): void {
  render(null, container);
  container.remove();
  forgetSession('spec-tui');
}

export const OK_TOOL: ToolCallData = {
  id: 'tui-ok',
  type: 'bash',
  name: 'bash',
  title: 'Bash',
  status: 'success',
  command: 'bun test',
  detail: 'bun test',
  output: 'TUI_OUTPUT_TOKEN',
  intent: 'Running the suite',
  details: { wallTimeMs: 599, exitCode: 0 },
} as ToolCallData;

export const FAILED_TOOL: ToolCallData = {
  id: 'tui-fail',
  type: 'bash',
  name: 'bash',
  title: 'Bash',
  status: 'error',
  command: 'bun test',
  detail: 'bun test',
  output: 'boom',
  details: { exitCode: 1 },
} as ToolCallData;

export const RUNNING_TOOL: ToolCallData = {
  id: 'tui-run',
  type: 'bash',
  name: 'bash',
  title: 'Bash',
  status: 'running',
  command: 'bun run build',
  detail: 'bun run dev',
  output: '',
} as ToolCallData;

export const EDIT_TOOL: ToolCallData = {
  id: 'tui-edit',
  type: 'edit_file',
  name: 'edit',
  title: 'Edit',
  status: 'success',
  target: 'src/app.ts',
  detail: 'src/app.ts',
  output: 'Applied 6 changes.',
  details: { diff: 'a\n+b\n+c\n-d\n' },
} as ToolCallData;

/** A command longer than any row can show, so the browser must ellipsize it
 *  (its text is never pre-clipped in the header). */
export const LONG_COMMAND = `bun test ${'--filter '.repeat(14)}`;
export const LONG_COMMAND_TOOL: ToolCallData = {
  id: 'tui-long',
  type: 'bash',
  name: 'bash',
  title: 'Bash',
  status: 'success',
  command: LONG_COMMAND,
  detail: LONG_COMMAND,
  input: { command: LONG_COMMAND },
  output: '',
} as ToolCallData;

/** `eval` names its cell in the TITLE (`input.title`) and has no subject, so
 *  the trailing group must still reach the right edge. */
export const EVAL_TOOL: ToolCallData = {
  id: 'tui-eval',
  type: 'eval',
  name: 'eval',
  title: 'Eval',
  status: 'success',
  input: { code: '1 + 1', title: 'Run the suite' },
  output: '2',
} as ToolCallData;

/** Render one section holding `tools` into this case's container. */
export async function mount(tools: ToolCallData[]): Promise<HTMLElement> {
  await act(async () => {
    render(
      h(SessionStateProvider, {
        sessionId: 'spec-tui',
        children: h(ToolCallingSection, { tools }),
      }),
      container,
    );
  });
  return container;
}

/** Drop the rendered tree without ending the case (the next `mount` reuses it). */
export function unmountTui(): void {
  render(null, container);
}

export function row(el: HTMLElement): HTMLElement {
  const found = el.querySelector('[data-tool-row="tui"]');
  if (!found) throw new Error('no tui row');
  return found as HTMLElement;
}

export function head(el: HTMLElement): HTMLElement {
  return row(el).querySelector('button') as HTMLElement;
}

/** The head's own spans, in order: glyph wrapper, title, subject, outcome… */
export function headClasses(el: HTMLElement): string[] {
  return Array.from(head(el).children).map((child) => (child as HTMLElement).className);
}

/** The trailing facts group — its leading dot is conditional on the subject. */
export function factsSpan(el: HTMLElement): HTMLElement {
  const found = row(el).querySelector('[data-tui-facts]');
  if (!found) throw new Error('no facts group in the row');
  return found as HTMLElement;
}

/** The bracketed outcome — the row's last word, beside the toggle glyph. */
export function outcomeSpan(el: HTMLElement): HTMLElement {
  const found = Array.from(row(el).querySelectorAll('span')).find((node) =>
    /^\[(done|failed|running|aborted|skipped)\]$/.test(node.textContent ?? ''),
  );
  if (!found) throw new Error('no outcome span in the row');
  return found as HTMLElement;
}
