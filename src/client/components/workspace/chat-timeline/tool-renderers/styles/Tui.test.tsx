/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The `tui` style — omp's terminal transcript, drawn as coloured text.
 *
 * The style is deliberately NOT a card: omp's terminal writes a call as a
 * status line (`✔ Bash: bun test · 599ms [done]`), and the colour carries what
 * a box would otherwise carry with borders. These are the properties that make
 * it that line rather than a recoloured card.
 *
 * - No frame at all — no border, no fill, no radius on the row. A regression
 *   that reintroduces a card is visible here as a class.
 * - Three separate claims, three separate colours: the outcome (`--theme-success`
 *   / `--theme-error` / `--theme-info` for a live run), the tool NAME in the
 *   accent, the SUBJECT in the meta hue. Merging the last two is the reported
 *   defect — the head then reads as one undifferentiated run of text.
 * - Facts are terminal text (`599ms · exit 0`), not pills, and a diff keeps
 *   `+4` green and `−1` red inside one statement.
 * - The connector before the facts exists only while the subject is clipped
 *   (the browser's `…`): it continues a cut, and on a subject that fits the
 *   facts are flush right so the dot floated in front of them.
 * - The outcome is led by its own dot — `11 lines · [done]` — because the
 *   facts and the outcome are two claims, not one run of text. The dot is
 *   dropped when nothing sits to its left, so a bare row never shows an orphan
 *   `· [done]`.
 * - The trailing group (facts, `[done]`, toggle) is FLUSH RIGHT: the subject
 *   fills the gap and the browser ellipsizes it there. The subject is never
 *   pre-clipped — a literal `…` mid-row left the group short of the edge.
 * - The head is the toggle, with the SHARED wording (`toolToggleLabel`), so
 *   `chat.e2e.ts`'s `[aria-label^="Expand "]` collection and `mobile.e2e.ts`'s
 *   `/^Expand Bash/` click still work, and the section's per-call intent
 *   heading is untouched (it is drawn outside the renderer).
 *
 * What the head DOES when clicked is `Tui.toggle.test.tsx`; the fixtures and
 * lookups both files use are in `tui-test-util.ts`.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import {
  beginTuiCase,
  EDIT_TOOL,
  endTuiCase,
  EVAL_TOOL,
  FAILED_TOOL,
  factsSpan,
  head,
  headClasses,
  installTuiDom,
  LONG_COMMAND,
  LONG_COMMAND_TOOL,
  mount,
  OK_TOOL,
  outcomeSpan,
  restoreTuiDom,
  row,
  RUNNING_TOOL,
  unmountTui,
} from '@/client/components/workspace/chat-timeline/tool-renderers/styles/tui-test-util';
import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';

/**
 * happy-dom lays nothing out, so the subject's clipping is stubbed at the
 * PROTOTYPE level (the same shim `OptionRow.test.tsx` uses). Without it the
 * subject would always measure as fitting and the conditional connector could
 * not be tested at all.
 */
let subjectOverflows = false;
let originalClientWidth: PropertyDescriptor | undefined;
let originalScrollWidth: PropertyDescriptor | undefined;

beforeAll(() => {
  installTuiDom();
  originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  originalScrollWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => 140,
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get: () => (subjectOverflows ? 420 : 140),
  });
});
afterAll(() => {
  if (originalClientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', originalClientWidth);
  if (originalScrollWidth) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', originalScrollWidth);
  restoreTuiDom();
});
beforeEach(beginTuiCase);
afterEach(() => {
  subjectOverflows = false;
  endTuiCase();
});

describe('the tui style', () => {
  test('the section announces the style and draws a LINE, not a card', async () => {
    const el = await mount([OK_TOOL]);
    expect(el.querySelector('[data-tool-section]')?.getAttribute('data-tool-style')).toBe('tui');

    const frame = row(el);
    // The row is the transcript's own type, at the same size as every other
    // style — not a monospace island inside the answer.
    expect(frame.className).not.toContain('font-mono');
    expect(head(el).className).toContain('text-[12px]');
    // No card: no border, no fill, no rounded frame on the row.
    expect(frame.className).not.toContain('border');
    expect(frame.className).not.toContain('rounded');
    expect(frame.className).not.toContain('bg-');
  });

  test('the row is one status line: glyph, title, subject, facts, outcome', async () => {
    const el = await mount([OK_TOOL]);
    const text = head(el).textContent ?? '';
    expect(text).toContain('Bash');
    expect(text).toContain(':');
    expect(text).toContain('bun test');
    // The outcome is the line's last word, on the row rather than inside the
    // expand control, so it can sit beside the toggle.
    expect(row(el).textContent).toContain('[done]');
    // …and the same word for a screen reader, from the shared glyph table.
    expect(head(el).querySelector('.sr-only')?.textContent).toBe('Done');
  });

  test('the outcome sits beside the toggle, after the facts', async () => {
    const el = await mount([OK_TOOL]);
    const outcome = outcomeSpan(el);
    // Document order is the visual order on one flex line: the facts end the
    // head, the connector leads the outcome, and the toggle closes the row.
    const headEl = head(el);
    expect(headEl.textContent).toContain('599ms');
    expect(headEl.nextElementSibling?.textContent).toBe('·');
    expect(outcome.previousElementSibling?.textContent).toBe('·');
    expect(outcome.nextElementSibling?.textContent).toContain('▸');
  });

  test('the connector before the facts follows the subject’s ellipsis', async () => {
    const fits = await mount([OK_TOOL]);
    // The whole subject is on the line, so the facts stand alone at the right
    // edge — no dot floats in front of them.
    expect(factsSpan(fits).textContent?.startsWith('exit 0')).toBe(true);

    unmountTui();
    subjectOverflows = true;
    const clipped = await mount([OK_TOOL]);
    // The subject is cut by the browser's `…`, and the dot continues it into
    // the facts.
    expect(factsSpan(clipped).textContent?.startsWith('· exit 0')).toBe(true);
  });

  test('the outcome is led by its own connector dot', async () => {
    const el = await mount([OK_TOOL]);
    const dot = outcomeSpan(el).previousElementSibling as HTMLElement | null;
    // `11 lines · [done]` — the facts and the outcome never read as one run.
    expect(dot?.textContent).toBe('·');
    expect(dot?.className).toContain('text-ink/25');
  });

  test('a trailing group with nothing in it drops the outcome connector', async () => {
    // An `edit` with no diff and no details states no facts (the output
    // fallback skips a file body), and the row has no artifact or reminder for
    // its action slot.
    const bare = {
      id: 'tui-bare',
      type: 'edit_file',
      name: 'edit',
      title: 'Edit',
      status: 'success',
      target: 'src/app.ts',
      detail: 'src/app.ts',
      output: '',
    } as ToolCallData;
    const el = await mount([bare]);
    expect(outcomeSpan(el).previousElementSibling).toBe(head(el));
    // No dot anywhere: `Edit : src/app.ts [done]` with no orphan `·`.
    expect(row(el).textContent).not.toContain('·');
  });

  test('a row-actions chip is a left neighbour and keeps the connector', async () => {
    // A reminder envelope draws the action slot's badge even though the edit
    // states no facts, so the dot has something to attach to.
    const reminded = {
      id: 'tui-reminded',
      type: 'edit_file',
      name: 'edit',
      title: 'Edit',
      status: 'success',
      target: 'src/app.ts',
      detail: 'src/app.ts',
      output: '<system-reminder>Every turn MUST end with a tool call.</system-reminder>',
    } as ToolCallData;
    const el = await mount([reminded]);
    expect(row(el).textContent).toContain('Reminder');
    expect(outcomeSpan(el).previousElementSibling?.textContent).toBe('·');
  });

  test('the subject fills up to the facts, which own the auto margin', async () => {
    const el = await mount([LONG_COMMAND_TOOL]);
    const children = Array.from(head(el).children) as HTMLElement[];
    const subject = children.find((node) => node.className.includes('text-meta-text'));
    if (!subject) throw new Error('no subject span in the head');
    // The subject fills the gap so the browser ellipsizes it at the facts'
    // edge; a shrinking box left that group short of the row's edge.
    expect(subject.className).toContain('flex-1');
    expect(subject.className).toContain('truncate');
    // No literal `…` from the header: the full command reaches the row.
    expect(subject.textContent).toBe(LONG_COMMAND);
    expect(subject.textContent?.endsWith('…')).toBe(false);
    // The outcome stays outside the head, so the subject's width cannot move it.
    expect(children.some((node) => node.textContent === '[done]')).toBe(false);
  });

  test('a subject-less call (eval) still pins its outcome to the right edge', async () => {
    const el = await mount([EVAL_TOOL]);
    const children = Array.from(head(el).children) as HTMLElement[];
    expect(children.some((node) => node.className.includes('text-meta-text'))).toBe(false);
    // The head takes the free space itself (`flex-1`); the outcome and the
    // toggle follow it at the row's right edge.
    expect(head(el).className).toContain('flex-1');
    const outcome = outcomeSpan(el);
    // No facts and no actions, so no connector precedes the outcome either.
    expect(head(el).nextElementSibling).toBe(outcome);
    expect(outcome.nextElementSibling?.textContent).toContain('▸');
  });

  test('title and subject are different colours', async () => {
    const el = await mount([OK_TOOL]);
    const classes = headClasses(el);
    // The name is the accent, the subject the meta hue — the two halves of the
    // head must never render as one undifferentiated string.
    const title = classes.find((cls) => cls.includes('text-info-text'));
    const subject = classes.find((cls) => cls.includes('text-meta-text'));
    expect(title).toBeDefined();
    expect(subject).toBeDefined();
    expect(title).not.toBe(subject);
  });

  test('the outcome colour follows the call state', async () => {
    const ok = await mount([OK_TOOL]);
    expect(outcomeSpan(ok).textContent).toBe('[done]');
    expect(outcomeSpan(ok).className).toContain('text-success-text');

    unmountTui();
    const failed = await mount([FAILED_TOOL]);
    expect(outcomeSpan(failed).textContent).toBe('[failed]');
    expect(outcomeSpan(failed).className).toContain('text-error-text');

    unmountTui();
    const running = await mount([RUNNING_TOOL]);
    expect(outcomeSpan(running).textContent).toBe('[running]');
    expect(outcomeSpan(running).className).toContain('text-info-text');
  });

  test('the collapsed line states the facts as terminal text', async () => {
    const el = await mount([OK_TOOL]);
    const text = row(el).textContent ?? '';
    expect(text).toContain('599ms');
    expect(text).toContain('exit 0');
    // One statement, not a row of pills.
    expect(text).toContain('·');
    // The facts are NOT behind the toggle: they are on the collapsed line.
    expect(head(el).textContent).toContain('599ms');
  });

  test('a diff keeps its two halves coloured inside one fact', async () => {
    const el = await mount([EDIT_TOOL]);
    const text = row(el).textContent ?? '';
    expect(text).toContain('+2');
    expect(text).toContain('−1');
    const marks = Array.from(row(el).querySelectorAll('.text-success-text, .text-error-text')) as HTMLElement[];
    expect(marks.some((node) => node.textContent === '+2')).toBe(true);
    expect(marks.some((node) => node.textContent === '−1')).toBe(true);
  });

  test('the per-card intent heading the section draws survives the style', async () => {
    const el = await mount([OK_TOOL]);
    expect(el.textContent).toContain('Running the suite');
  });
});
