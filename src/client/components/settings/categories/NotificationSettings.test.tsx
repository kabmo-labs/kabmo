/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The system-notification preferences: two delivery switches and three events.
 *
 * The events ship FALSE, and the UI is where that promise becomes a
 * user-visible fact: a default of `true` would show three switches already on,
 * and the first agent run would ask the OS for permission nobody chose. The two
 * platform masters are the opposite — they ship ON so an install that already
 * opted into an event keeps receiving it — and every toggle must write ONE key,
 * because the settings modal persists the diff.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import { NotificationSettings } from '@/client/components/settings/categories/NotificationSettings';
import { DEFAULT_SETTINGS } from '@/shared/lib/settings/defaults';
import {
  DEFAULT_DONE_SOUND_ID,
  customSoundChoice,
  type NotificationSoundRecord,
} from '@/shared/lib/notifications/sound-catalog';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { SettingsState } from '@/shared/types';

let container: HTMLElement | undefined;
const originalFetch = globalThis.fetch;
const SAVED: NotificationSoundRecord = {
  id: 'snd-1',
  name: 'Airhorn',
  mime: 'audio/wav',
  size: 2048,
  createdAt: 1,
  url: '/api/settings/notification-sounds?id=snd-1',
};

interface RecordedRequest {
  url: string;
  method: string;
  form?: FormData;
}

/** Answer the saved-sound list and record writes. */
function stubLibrary(sounds: NotificationSoundRecord[] = [], uploaded?: NotificationSoundRecord): RecordedRequest[] {
  const requests: RecordedRequest[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (method === 'POST') {
      if (init?.body instanceof FormData) {
        requests.push({ url, method, form: init.body });
        return Response.json({ success: true, sound: uploaded ?? SAVED });
      }
      const body = JSON.parse(String(init?.body));
      requests.push({ url, method });
      if (body.action === 'delete') return Response.json({ success: true, deleted: body.id });
      return Response.json({ success: true });
    }
    requests.push({ url, method });
    return Response.json({ sounds });
  }) as typeof fetch;
  return requests;
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

beforeEach(() => {
  stubLibrary();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete window.__kabmoCall;
  if (container) {
    render(null, container);
    container.remove();
    container = undefined;
  }
});

afterAll(() => {
  restoreDomGlobals();
});

type Updater = Partial<SettingsState> | ((prev: SettingsState) => SettingsState);

function mount(
  onUpdate: (updater: Updater) => void,
  settings: Partial<SettingsState> = {},
): HTMLElement {
  const host = document.createElement('div');
  container = host;
  document.body.append(host);
  act(() => {
    render(
      h(NotificationSettings, { settings: { ...DEFAULT_SETTINGS, ...settings }, onUpdate }),
      host,
    );
  });
  return host;
}

function switches(): HTMLElement[] {
  return [...document.querySelectorAll('[role="switch"]')] as HTMLElement[];
}

/** Let the mount effect's async grant read settle. */
function tick(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, 0);
  return promise;
}

function switchNamed(label: string): HTMLElement | undefined {
  return switches().find((toggle) => toggle.getAttribute('aria-label')?.includes(label));
}

function pickerNamed(label: string): HTMLButtonElement {
  const picker = document.querySelector(`button[role="combobox"][aria-label="${label}"]`) as HTMLButtonElement | null;
  if (!picker) throw new Error(`no picker named "${label}"`);
  return picker;
}

function chooseOption(trigger: HTMLButtonElement, text: string): void {
  act(() => {
    trigger.click();
  });
  const option = [...document.querySelectorAll('[role="option"]')].find((row) =>
    row.textContent?.includes(text),
  ) as HTMLButtonElement | undefined;
  expect(option, `no option containing "${text}"`).toBeDefined();
  act(() => {
    option?.click();
  });
}

describe('NotificationSettings', () => {
  test('both delivery sections are on and the three events are off on a fresh install', () => {
    mount(() => {});
    // Sound, Desktop, Mobile, then the three event preferences.
    const [, desktop, mobile, ...events] = switches();
    expect(desktop.getAttribute('aria-checked')).toBe('true');
    expect(mobile.getAttribute('aria-checked')).toBe('true');
    expect(events).toHaveLength(3);
    for (const toggle of events) expect(toggle.getAttribute('aria-checked')).toBe('false');
  });

  test('disabling the Desktop section writes only its key', () => {
    const updates: Updater[] = [];
    mount((update) => updates.push(update));

    act(() => {
      switchNamed('Desktop notifications')?.click();
    });
    expect(updates).toEqual([{ notifyDesktopEnabled: false }]);
  });

  test('disabling the Mobile section writes only its key', () => {
    const updates: Updater[] = [];
    mount((update) => updates.push(update));

    act(() => {
      switchNamed('Mobile notifications')?.click();
    });
    expect(updates).toEqual([{ notifyMobileEnabled: false }]);
  });

  test('turning Run finished on writes only that key', () => {
    const updates: Updater[] = [];
    mount((update) => updates.push(update));
    const finish = switchNamed('Run finished');
    expect(finish).toBeDefined();

    act(() => {
      finish?.click();
    });
    expect(updates).toEqual([{ notifyOnFinish: true }]);
  });

  test('turning Waiting for you on writes its own key', () => {
    const updates: Updater[] = [];
    mount((update) => updates.push(update));

    act(() => {
      switchNamed('Waiting for you')?.click();
    });
    expect(updates).toEqual([{ notifyOnAsk: true }]);
  });

  test('a denied system grant is stated, with the screen that fixes it', async () => {
    const calls: string[] = [];
    window.__kabmoCall = (method) => {
      calls.push(method);
      return Promise.resolve(
        method === 'notification_state' ? { status: 'denied', canOpenSettings: true } : null,
      );
    };

    const host = mount(() => {}, { notifyOnFinish: true });
    await act(async () => {
      await tick();
    });

    // The switches are the app's preference and stay on; the OS refusal is the
    // fact that was invisible, and it is what the user has to act on.
    expect(host.textContent).toContain('The system is blocking Kabmo');
    const open = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Open system settings',
    );
    expect(open).toBeDefined();

    act(() => open?.click());
    expect(calls).toContain('notification_settings_open');
  });

  test('the sound volume slider defaults to 100% and writes only its key', () => {
    const updates: Updater[] = [];
    const host = mount((update) => updates.push(update));
    const slider = host.querySelector('input[type="range"]') as HTMLInputElement | null;
    expect(slider).not.toBeNull();
    expect(slider?.min).toBe('0');
    expect(slider?.max).toBe('100');
    expect(slider?.value).toBe('100');

    if (slider) slider.value = '35';
    act(() => {
      slider?.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    expect(updates).toEqual([{ notificationSoundVolume: 35 }]);
  });

  test('the two cues default differently and choosing one writes only its key', () => {
    const updates: Updater[] = [];
    mount((update) => updates.push(update));

    const done = pickerNamed('Done sound');
    expect(done.textContent).toContain('Classic chime');
    expect(pickerNamed('Waiting for answer sound').textContent).toContain('Waiting cue');

    chooseOption(done, 'Soft bell');
    expect(updates).toEqual([{ notificationSoundDone: 'soft-bell' }]);
  });

  test('a saved upload is listed in both pickers and selectable', async () => {
    stubLibrary([SAVED]);
    const updates: Updater[] = [];
    const host = mount((update) => updates.push(update));
    await act(async () => {
      await tick();
    });
    expect(host.textContent).toContain('Airhorn');

    chooseOption(pickerNamed('Waiting for answer sound'), 'Airhorn');
    expect(updates).toEqual([{ notificationSoundWait: customSoundChoice(SAVED.id) }]);
  });

  test('uploading saves the sound and selects it for that cue', async () => {
    const uploaded: NotificationSoundRecord = {
      ...SAVED,
      id: 'snd-2',
      name: 'My Bell',
      url: '/api/settings/notification-sounds?id=snd-2',
    };
    const requests = stubLibrary([], uploaded);
    const updates: Updater[] = [];
    const host = mount((update) => updates.push(update));

    const input = host.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([new Uint8Array([1, 2, 3])], 'My Bell.wav', { type: 'audio/wav' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    await act(async () => {
      input.dispatchEvent(new window.Event('change', { bubbles: true }));
      await tick();
    });

    const upload = requests.find((request) => request.method === 'POST');
    expect(upload?.url).toBe('/api/settings/notification-sounds');
    expect(upload?.form?.get('name')).toBe('My Bell.wav');
    expect(updates).toEqual([{ notificationSoundDone: customSoundChoice(uploaded.id) }]);
    expect(host.textContent).toContain('Saved "My Bell"');
  });

  test('deleting a selected saved sound resets only the cues that used it', async () => {
    const choice = customSoundChoice(SAVED.id);
    stubLibrary([SAVED]);
    const updates: Updater[] = [];
    const host = mount((update) => updates.push(update), {
      notificationSoundDone: choice,
      notificationSoundWait: 'deep-settle',
    });
    await act(async () => {
      await tick();
    });

    const remove = host.querySelector(`button[aria-label="Delete ${SAVED.name}"]`) as HTMLButtonElement | null;
    expect(remove).not.toBeNull();
    await act(async () => {
      remove?.click();
      await tick();
    });
    expect(updates).toEqual([{ notificationSoundDone: DEFAULT_DONE_SOUND_ID }]);
    expect(host.querySelector(`button[aria-label="Delete ${SAVED.name}"]`)).toBeNull();
  });

  test('a fresh install with every event off says nothing about the grant', async () => {
    window.__kabmoCall = (method) =>
      Promise.resolve(
        method === 'notification_state' ? { status: 'denied', canOpenSettings: true } : null,
      );

    const host = mount(() => {});
    await act(async () => {
      await tick();
    });

    expect(host.textContent).not.toContain('The system is blocking Kabmo');
  });
});
