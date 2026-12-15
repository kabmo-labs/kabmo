/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** Permission, the two transports, and the refusals that must stay quiet. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';

import {
  notificationPermission,
  openNotificationSettings,
  readNotificationGrant,
  requestNotificationPermission,
  resetNotificationPermission,
  showOsNotification,
} from '@/client/lib/notifications/os';
import { clearCustomSoundCache } from '@/client/lib/notifications/custom-sound';

const DOM_GLOBALS = ['window', 'document', 'navigator'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
const originalFetch = globalThis.fetch;
let win: Window;

beforeEach(() => {
  win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
});

afterEach(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) target[key] = nativeGlobals[key];
  // The grant is module state: a denial measured here must not silence the
  // next suite's chime.
  resetNotificationPermission();
  globalThis.fetch = originalFetch;
  clearCustomSoundCache();
});

describe('a browser without the Notification API', () => {
  test('refuses permission instead of throwing', async () => {
    expect(await requestNotificationPermission()).toBe(false);
  });

  test('reports an unknown grant and has no settings screen', async () => {
    // Not `denied`: nothing refused anything, and a guess would either silence
    // the page's own chime or show an unfixable warning.
    expect(await readNotificationGrant()).toEqual({ status: 'unknown', canOpenSettings: false });
    expect(notificationPermission()).toBe('unknown');
    expect(await openNotificationSettings()).toBe(false);
  });

  test('drops the banner instead of throwing', async () => {
    await expect(showOsNotification({ title: 'Kabmo', body: 'Done.', kind: 'finish' })).resolves.toBeUndefined();
  });
});

describe('inside a Kabmo shell', () => {
  type Call = { method: string; params?: Record<string, unknown> };

  function installShell(answer: (call: Call) => unknown): Call[] {
    const calls: Call[] = [];
    window.__kabmoCall = (method, params) => {
      calls.push({ method, params });
      return Promise.resolve(answer({ method, params }));
    };
    return calls;
  }

  afterEach(() => {
    delete window.__kabmoCall;
  });

  test('permission and the banner use the shell, not the browser API', async () => {
    const calls = installShell(({ method }) =>
      method === 'notification_request' ? { granted: true } : null);

    expect(await requestNotificationPermission()).toBe(true);
    await showOsNotification({
      title: 'Fix the build',
      body: 'Waiting for you.',
      kind: 'ask',
      tag: 'ask:s1',
      sessionId: 's1',
    });

    expect(calls).toEqual([
      { method: 'notification_request', params: {} },
      {
        method: 'notification_show',
        params: {
          title: 'Fix the build',
          body: 'Waiting for you.',
          kind: 'ask',
          tag: 'ask:s1',
          sessionId: 's1',
        },
      },
    ]);
  });

  test('the selected preset and uploaded WAV cross the bridge', async () => {
    const calls = installShell(() => ({ shown: true }));
    const wav = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
    ]);
    globalThis.fetch = (async () => new Response(wav, { status: 200 })) as unknown as typeof fetch;

    await showOsNotification({
      title: 'Kabmo',
      body: 'Done.',
      kind: 'finish',
      sound: 'soft-bell',
    });
    await showOsNotification({
      title: 'Kabmo',
      body: 'Done.',
      kind: 'finish',
      sound: 'custom:snd-1',
    });

    expect(calls[0]?.params).toEqual({
      title: 'Kabmo',
      body: 'Done.',
      kind: 'finish',
      sound: 'soft-bell',
    });
    expect(calls[1]?.params?.sound).toBe('custom:snd-1');
    const encoded = String(calls[1]?.params?.soundData ?? '');
    expect([...Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0))]).toEqual([...wav]);
  });

  test('the event moment and its duration travel as strings', async () => {
    const calls = installShell(() => ({ shown: true }));

    await showOsNotification({
      title: 'Fix the build',
      body: 'The run finished.',
      kind: 'finish',
      tag: 'finish:s1',
      sessionId: 's1',
      at: 1_763_000_000_000,
      durationMs: 192_000,
    });

    // Form-encoded transport: every param is a string, and a shell without the
    // slot ignores the ones it cannot draw.
    expect(calls[0]?.params).toEqual({
      title: 'Fix the build',
      body: 'The run finished.',
      kind: 'finish',
      tag: 'finish:s1',
      sessionId: 's1',
      when: '1763000000000',
      durationMs: '192000',
    });
  });

  test('an untagged notification does not send an empty tag', async () => {
    const calls = installShell(() => null);
    await showOsNotification({ title: 'Kabmo', body: 'Done.', kind: 'finish' });
    expect(calls[0]).toEqual({
      method: 'notification_show',
      params: { title: 'Kabmo', body: 'Done.', kind: 'finish' },
    });
  });

  test('a refused command is reported as false, never as a grant', async () => {
    window.__kabmoCall = () => Promise.reject(new Error('This shell does not support notification_request.'));
    expect(await requestNotificationPermission()).toBe(false);
    // The refusal must not escape as an unhandled rejection.
    await expect(showOsNotification({ title: 'Kabmo', body: 'Done.', kind: 'finish' })).resolves.toBeUndefined();
  });

  test('the grant is read without prompting', async () => {
    const calls = installShell(({ method }) =>
      method === 'notification_state' ? { status: 'denied', canOpenSettings: true } : null);

    expect(await readNotificationGrant()).toEqual({ status: 'denied', canOpenSettings: true });
    // What `nativeBannerPlaysSound` reads synchronously, with no second IPC.
    expect(notificationPermission()).toBe('denied');
    expect(calls.map((call) => call.method)).toEqual(['notification_state']);
  });

  test('a malformed answer is unknown, not a refusal', async () => {
    installShell(() => ({ status: 'maybe', canOpenSettings: 'yes' }));
    expect(await readNotificationGrant()).toEqual({ status: 'unknown', canOpenSettings: false });
  });

  test('a shell that does not answer the command is unknown', async () => {
    window.__kabmoCall = () => Promise.reject(new Error('This shell does not support notification_state.'));
    expect(await readNotificationGrant()).toEqual({ status: 'unknown', canOpenSettings: false });
    expect(notificationPermission()).toBe('unknown');
  });

  test('a refused prompt is remembered as denied', async () => {
    installShell(() => ({ granted: false }));
    expect(await requestNotificationPermission()).toBe(false);
    expect(notificationPermission()).toBe('denied');
  });

  test('opening the system settings goes through the shell', async () => {
    const calls = installShell(() => null);
    expect(await openNotificationSettings()).toBe(true);
    expect(calls).toEqual([{ method: 'notification_settings_open', params: {} }]);
  });

  test('a refused settings command is reported as false', async () => {
    window.__kabmoCall = () => Promise.reject(new Error('This shell does not support notification_settings_open.'));
    expect(await openNotificationSettings()).toBe(false);
  });
});
