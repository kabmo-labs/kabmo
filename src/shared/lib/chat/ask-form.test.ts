/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';

import { parseAskForm } from '@/shared/lib/chat/ask-form';

describe('parseAskForm', () => {
  test('reads a radio group as one question with its legend, options and recorded pick', () => {
    const questions = parseAskForm(`<form>
      <fieldset>
        <legend>Session store</legend>
        <p>Sessions live in memory and are lost on restart.</p>
        <label><input type="radio" name="store" value="sqlite" checked> SQLite</label>
        <label><input type="radio" name="store" value="redis"> Redis</label>
      </fieldset>
    </form>`);

    expect(questions).toHaveLength(1);
    expect(questions[0].id).toBe('store');
    expect(questions[0].question).toBe('Sessions live in memory and are lost on restart.');
    expect(questions[0].kind).toBe('choice');
    expect(questions[0].multi).toBe(false);
    expect(questions[0].options.map((option) => option.label)).toEqual([
      'SQLite',
      'Redis',
      'Other (type your own)',
    ]);
    expect(questions[0].options.map((option) => option.value)).toEqual(['sqlite', 'redis', undefined]);
    expect(questions[0].recommended).toBe(0);
  });

  test('a fieldset starts its own section, so a paragraph before it does not caption the field', () => {
    // omp's own tool example: the paragraph is context, the legend names the
    // group. Borrowing the paragraph made the live dialog title unmatchable.
    const questions = parseAskForm(`<form>
      <p>Sessions live in memory and are lost on restart.</p>
      <fieldset>
        <legend>Session store</legend>
        <label><input type="radio" name="store" value="sqlite" checked> SQLite</label>
        <label><input type="radio" name="store" value="redis"> Redis</label>
      </fieldset>
      <label>Session lifetime (days) <input type="number" name="ttl_days" value="30"></label>
    </form>`);

    expect(questions.map((question) => question.question)).toEqual(['Session store', 'Session lifetime (days)']);
    expect(questions[0].recommended).toBe(0);
  });

  test('falls back to the legend, then to the control name, when nothing captions the field', () => {
    const questions = parseAskForm(`<form>
      <fieldset>
        <legend>Authentication</legend>
        <label>Token <input name="token"></label>
        <input name="sentry_dsn">
      </fieldset>
    </form>`);

    expect(questions.map((question) => question.question)).toEqual(['Token', 'sentry dsn']);
    // The legend already titled the section; the caption is the nearest text block.
    expect(questions[0].kind).toBe('text');
  });

  test('reads a checkbox group as multi-select and keeps an explicit Other row', () => {
    const questions = parseAskForm(`<form>
      <p>Which sources?</p>
      <label><input type="checkbox" name="sources" value="git"> Git</label>
      <label><input type="checkbox" name="sources" value="jira" checked> Jira</label>
      <label><input type="checkbox" name="sources" value="other"> Other (describe)</label>
    </form>`);

    expect(questions[0]).toMatchObject({ id: 'sources', multi: true, question: 'Which sources?' });
    expect(questions[0].options.map((option) => option.label)).toEqual(['Git', 'Jira', 'Other (describe)']);
  });

  test('a lone checkbox asks its own label and gains no Other row', () => {
    const questions = parseAskForm(`<form>
      <label><input type="checkbox" name="agree" value="yes"> I agree to the terms</label>
    </form>`);

    expect(questions).toHaveLength(1);
    expect(questions[0]).toMatchObject({ id: 'agree', question: 'I agree to the terms', multi: true });
    expect(questions[0].options.map((option) => option.label)).toEqual(['I agree to the terms']);
  });

  test('reads a select with its options, first enabled preselected, and no Other row', () => {
    const questions = parseAskForm(`<form>
      <label>Session lifetime <input type="number" name="ttl_days" value="30" min="1"></label>
      <fieldset>
        <legend>Store</legend>
        <select name="store">
          <option value="sqlite">SQLite</option>
          <option value="redis" disabled>Redis</option>
        </select>
      </fieldset>
    </form>`);

    expect(questions.map((question) => question.question)).toEqual(['Session lifetime', 'Store']);
    expect(questions[0]).toMatchObject({ id: 'ttl_days', kind: 'text', multi: false });
    expect(questions[1].options.map((option) => option.label)).toEqual(['SQLite', 'Redis']);
    expect(questions[1].recommended).toBe(0);
  });

  test('reads a textarea and a <label for> outside the control', () => {
    const questions = parseAskForm(`<form>
      <label for="notes">Notes</label>
      <p>Anything else?</p>
      <textarea id="notes" name="notes">line one</textarea>
    </form>`);

    expect(questions[0]).toMatchObject({ id: 'notes', question: 'Notes', kind: 'text' });
  });

  test('keeps inline markup inside a label as text and drops unnamed controls', () => {
    const questions = parseAskForm(`<form>
      <label>Run <code>make</code> <strong>now</strong>? <input type="radio" name="run" value="yes"></label>
      <label><input type="radio" name="run" value="no"> later</label>
      <input value="unnamed">
    </form>`);

    expect(questions).toHaveLength(1);
    // No caption, legend or lone option to name it, so omp falls back to the name.
    expect(questions[0].question).toBe('run');
    expect(questions[0].options.map((option) => option.label)).toEqual([
      'Run make now?',
      'later',
      'Other (type your own)',
    ]);
  });

  test('falls back to the lone option label when a radio has no caption at all', () => {
    const questions = parseAskForm(`<form><label>Yes <input type="radio" name="ok" value="yes"></label></form>`);
    expect(questions[0].question).toBe('Yes');
  });

  // The question text is the key `splitAskFrames` matches a live dialog's title
  // against. Every case below was measured against omp's own `fieldQuestions`
  // (pi-tui `html-form/data.ts`) on a real session form; a divergence here is a
  // dialog that cannot be claimed and falls to the modal.
  test('a <label> wrapping a <select> names the question without the option text', () => {
    const questions = parseAskForm(`<form>
      <label>Akun yang dipakai di mobilebroadcast prod
        <select name="account">
          <option value="client">Akun client (punya client_id)</option>
          <option value="internal">Akun Jatis / internal</option>
        </select>
      </label>
    </form>`);

    expect(questions[0].question).toBe('Akun yang dipakai di mobilebroadcast prod');
    expect(questions[0].options.map((option) => option.label)).toEqual([
      'Akun client (punya client_id)',
      'Akun Jatis / internal',
    ]);
  });

  test('inline text before a control captions it, with or without a <br>', () => {
    const span = parseAskForm(`<form><span>Which database?</span><select name="db"><option>a</option><option>b</option></select></form>`);
    const br = parseAskForm(`<form>Which one?<br><select name="pick"><option>a</option><option>b</option></select></form>`);

    expect(span[0].question).toBe('Which database?');
    expect(br[0].question).toBe('Which one?');
  });

  test('a table of controls is layout: its cell text captions the field', () => {
    const questions = parseAskForm(`<form>
      <table><tr><td>Pick one</td><td><select name="pick"><option>a</option><option>b</option></select></td></tr></table>
    </form>`);

    expect(questions).toHaveLength(1);
    expect(questions[0]).toMatchObject({ id: 'pick', question: 'Pick one' });
  });

  test('an unclosed inline tag does not re-walk the rest of the form', () => {
    // A model wrote `<span class="truncate">` literally inside a code span, so
    // it never closes. Walking to the end of the document duplicated every
    // field after it, and the duplicated question could not be placed.
    const questions = parseAskForm(`<form>
      <p>a \`<span class="truncate">\` b</p>
      <fieldset><legend>Lokasi</legend><label><input type="radio" name="lokasi" value="a" checked> A</label></fieldset>
      <label>D <input type="text" name="d"></label>
    </form>`);

    expect(questions.map((question) => question.id)).toEqual(['lokasi', 'd']);
    expect(questions[0].options.map((option) => option.label)).toEqual(['A']);
  });

  test('a booldeck parses each card as a card question with yes/no/skip rows', () => {
    // omp 19.4.0's `<booldeck>`: every `<card name>` is one swipe card whose
    // question is its first text block and whose verdicts submit as
    // booleans. Without this the whole form parsed to nothing and the live
    // dialog could never be drawn.
    const questions = parseAskForm(`<form>
      <booldeck>
        <card name="finding-one">Refactor the auth helper?</card>
        <card name="finding-two">Lower the cache TTL?</card>
      </booldeck>
    </form>`);
    expect(questions).toHaveLength(2);
    expect(questions.map((question) => question.id)).toEqual(['finding-one', 'finding-two']);
    expect(questions[0].kind).toBe('card');
    expect(questions[0].question).toBe('Refactor the auth helper?');
    expect(questions[0].options.map((option) => [option.label, option.value])).toEqual([
      ['Yes', 'yes'],
      ['No', 'no'],
      ['Skip', 'skip'],
    ]);
  });

  test('a booldeck read only its first text block as the card question', () => {
    const questions = parseAskForm(`<form><booldeck><card name="c"><p>First block</p><p>Second block</p></card></booldeck></form>`);
    expect(questions[0].question).toBe('First block');
  });

  test('a booldeck resolves side labels per card over the deck', () => {
    const questions = parseAskForm(
      `<form><booldeck yes="Fix" no="Ignore"><card name="a">Leak?</card><card name="b" yes="Keep">TTL?</card></booldeck></form>`,
    );
    expect(questions[0].options.map((option) => option.label)).toEqual(['Fix', 'Ignore', 'Skip']);
    expect(questions[1].options.map((option) => option.label)).toEqual(['Keep', 'Ignore', 'Skip']);
  });

  test('a card without a name is not a question, and a card outside a deck is not either', () => {
    const questions = parseAskForm(`<form><booldeck><card>Nameless?</card><card name="named">Named?</card></booldeck></form>`);
    expect(questions.map((question) => question.id)).toEqual(['named']);
    expect(parseAskForm(`<form><card name="stray">Stray?</card></form>`)).toEqual([]);
  });

  test('a lone checkbox with no value asks its name, not the submitted "on"', () => {
    const questions = parseAskForm(`<form><input type="checkbox" name="ok"> I agree</form>`);
    expect(questions[0].question).toBe('ok');
  });
});
