/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The input and form kit.
 *
 * Each control is controlled (value + onChange), labelled the same way, and
 * rendered by a plugin's own test harness without a host. These tests pin that
 * contract: the frame exists, the change is reported, and the labelled message
 * is the right one.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import {
  ColorPicker,
  Combobox,
  DatePicker,
  FieldError,
  FieldHint,
  FileInput,
  FormActions,
  FormField,
  InputGroup,
  NumberInput,
  RadioGroup,
  SearchInput,
  Slider,
  Stepper,
  Switch,
  TagsInput,
  TextField,
  TimePicker,
  Toggle,
} from '@kabmo-labs/kabmo-ui/components';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event', 'KeyboardEvent'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
let window_: Window | null = null;
let container: HTMLDivElement;

function installDom(): void {
  window_ = new Window();
  const target = globalThis as unknown as Record<string, unknown>;
  const source = window_ as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = source[key];
  }
}

function restoreDom(): void {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    const value = nativeGlobals[key];
    if (value === undefined) delete target[key];
    else target[key] = value;
  }
  window_ = null;
}

beforeEach(() => {
  installDom();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDom();
});

function input(): HTMLInputElement {
  return container.querySelector('input') as HTMLInputElement;
}

describe('state controls', () => {
  test('Switch reports the next value from role=switch', () => {
    const seen: boolean[] = [];
    render(h(Switch, { checked: false, ariaLabel: 'Auto-update', onChange: (next) => seen.push(next) }), container);
    const button = container.querySelector('[role="switch"]') as HTMLButtonElement;
    expect(button.getAttribute('aria-checked')).toBe('false');
    button.click();
    expect(seen).toEqual([true]);
  });

  test('Toggle keeps a pressed state', () => {
    const seen: boolean[] = [];
    render(h(Toggle, { pressed: true, ariaLabel: 'Bold', onChange: (next) => seen.push(next), children: 'B' }), container);
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-pressed')).toBe('true');
    button.click();
    expect(seen).toEqual([false]);
  });

  test('RadioGroup is one native group', () => {
    const seen: string[] = [];
    render(
      h(RadioGroup, {
        legend: 'Scope',
        value: 'a',
        options: [
          { value: 'a', label: 'One' },
          { value: 'b', label: 'Two' },
        ],
        onChange: (next) => seen.push(next),
      }),
      container,
    );
    const radios = [...container.querySelectorAll('input[type="radio"]')] as HTMLInputElement[];
    expect(container.querySelector('legend')?.textContent).toBe('Scope');
    expect(radios[0].name).toBe(radios[1].name);
    radios[1].click();
    expect(seen).toEqual(['b']);
  });

  test('Slider reports a number', () => {
    const seen: number[] = [];
    render(h(Slider, { label: 'Opacity', value: 40, onChange: (next) => seen.push(next) }), container);
    const range = input();
    range.value = '60';
    range.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(seen).toEqual([60]);
  });
});

describe('text and number fields', () => {
  test('NumberInput treats empty as null and parses the rest', () => {
    const seen: Array<number | null> = [];
    render(h(NumberInput, { label: 'Retries', value: 2, onChange: (next) => seen.push(next) }), container);
    const field = input();
    field.value = '';
    field.dispatchEvent(new window.Event('input', { bubbles: true }));
    field.value = '42';
    field.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(seen).toEqual([null, 42]);
  });

  test('SearchInput and TextField report their text', () => {
    const search: string[] = [];
    const text: string[] = [];
    render(
      h('div', {}, [
        h(SearchInput, { key: 's', value: '', ariaLabel: 'Search', onChange: (next) => search.push(next) }),
        h(TextField, { key: 't', label: 'Name', value: '', onInput: (next) => text.push(next) }),
      ]),
      container,
    );
    const [searchField, textField] = [...container.querySelectorAll('input')] as HTMLInputElement[];
    searchField.value = 'needle';
    searchField.dispatchEvent(new window.Event('input', { bubbles: true }));
    textField.value = 'demo';
    textField.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(search).toEqual(['needle']);
    expect(text).toEqual(['demo']);
  });

  test('Combobox filters and commits a row', async () => {
    const seen: string[] = [];
    render(
      h(Combobox, {
        value: '',
        ariaLabel: 'Model',
        options: [
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ],
        onChange: (next) => seen.push(next),
      }),
      container,
    );
    const field = input();
    await act(async () => {
      field.dispatchEvent(new window.Event('focus', { bubbles: true }));
      field.value = 'be';
      field.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    const option = container.querySelector('[role="option"]') as HTMLButtonElement;
    expect(option.textContent).toContain('Beta');
    option.click();
    expect(seen).toEqual(['b']);
  });

  test('TagsInput adds on Enter and removes by name', async () => {
    const seen: string[][] = [];
    function Harness() {
      const [tags, setTags] = useState<string[]>(['one']);
      return h(TagsInput, {
        value: tags,
        ariaLabel: 'Tags',
        onChange: (next) => {
          seen.push(next);
          setTags(next);
        },
      });
    }
    render(h(Harness, {}), container);
    const field = input();
    await act(async () => {
      field.value = 'two';
      field.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    await act(async () => {
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(seen.at(-1)).toEqual(['one', 'two']);
    const remove = container.querySelector('button[aria-label="Remove one"]') as HTMLButtonElement;
    remove.click();
    expect(seen.at(-1)).toEqual(['two']);
  });
});

describe('native pickers and form structure', () => {
  test('File, colour, date and time inputs render', () => {
    render(
      h('div', {}, [
        h(FileInput, { key: 'f', label: 'File', onChange: () => {} }),
        h(ColorPicker, { key: 'c', label: 'Colour', value: '#ff0000', onChange: () => {} }),
        h(DatePicker, { key: 'd', label: 'Date', value: '2026-01-01', onChange: () => {} }),
        h(TimePicker, { key: 't', label: 'Time', value: '09:30', onChange: () => {} }),
      ]),
      container,
    );
    expect(container.querySelector('input[type="file"]')).not.toBeNull();
    expect(container.querySelector('input[type="color"]')).not.toBeNull();
    expect((container.querySelector('input[type="text"]') as HTMLInputElement).getAttribute('aria-label')).toBe(
      'Colour hex value',
    );
    expect(container.querySelector('input[type="date"]')).not.toBeNull();
    expect(container.querySelector('input[type="time"]')).not.toBeNull();
  });

  test('FormField shows the error instead of the hint', () => {
    render(
      h(FormField, {
        label: 'Name',
        hint: 'Keep it short',
        error: 'Taken',
        children: h('input', { id: 'name' }),
      }),
      container,
    );
    expect(container.querySelector('label')?.textContent).toBe('Name');
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Taken');
    expect(container.textContent).not.toContain('Keep it short');
  });

  test('FieldHint, FieldError, FormActions and InputGroup compose a form', () => {
    render(
      h('div', {}, [
        h(FieldHint, { key: 'h', children: 'hint' }),
        h(FieldError, { key: 'e', children: 'error' }),
        h(FormActions, { key: 'a', children: h('button', {}, 'Save') }),
        h(InputGroup, { key: 'g', prefix: 'https://', suffix: '.json', children: h('input', {}) }),
      ]),
      container,
    );
    expect(container.textContent).toContain('hint');
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('error');
    expect(container.textContent).toContain('Save');
    expect(container.textContent).toContain('https://');
    expect(container.textContent).toContain('.json');
  });

  test('Stepper clamps its value and reports both directions', () => {
    const seen: number[] = [];
    render(h(Stepper, { label: 'Count', value: 2, min: 0, max: 3, onChange: (next) => seen.push(next) }), container);
    const [down, up] = [...container.querySelectorAll('button')] as HTMLButtonElement[];
    down.click();
    up.click();
    expect(seen).toEqual([1, 3]);
  });

  test('Stepper ignores an empty or invalid field instead of writing 0/NaN', async () => {
    const seen: number[] = [];
    render(h(Stepper, { label: 'Count', value: 2, onChange: (next) => seen.push(next) }), container);
    const field = container.querySelector('input') as HTMLInputElement;
    await act(async () => {
      field.value = '';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(seen).toEqual([]);
    await act(async () => {
      field.value = '3';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(seen).toEqual([3]);
  });

  test('FormField labels the control it wraps without a caller id', () => {
    render(h(FormField, { label: 'Name', children: h('input', { id: 'inner' }) }), container);
    const label = container.querySelector('label') as HTMLLabelElement;
    expect(label.querySelector('input')).not.toBeNull();
    expect(label.getAttribute('for')).toBeNull();
  });

  test('Combobox closes its list when the press starts outside it', async () => {
    render(
      h(Combobox, {
        value: 'a',
        options: [{ value: 'a', label: 'Alpha' }],
        onChange: () => {},
        ariaLabel: 'Pick one',
      }),
      container,
    );
    const field = container.querySelector('input') as HTMLInputElement;
    await act(async () => field.focus());
    expect(container.querySelector('[role="listbox"]')).not.toBeNull();
    await act(async () => {
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    expect(container.querySelector('[role="listbox"]')).toBeNull();
  });
});
