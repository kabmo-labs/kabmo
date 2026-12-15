/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The selected notification sounds: presets resolve from the settings keys,
 * uploaded bytes are fetched once, decoded and played, and a failed fetch
 * retries on the next call rather than poisoning the cache.
 */

import { afterAll, afterEach, beforeAll, describe, expect, jest, test } from 'bun:test';
import { Window } from 'happy-dom';
import {
  playNotificationSoundChoice,
  playSoundForSlot,
  soundChoiceForSlot,
} from '@/client/hooks/ui/notification-sound';
import { clearCustomSoundCache } from '@/client/lib/notifications/custom-sound';
import { primeKabmoSettings } from '@/shared/lib/settings/client';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const originalFetch = globalThis.fetch;

class FakeBufferSource {
  buffer: unknown = null;
  readonly connections: unknown[] = [];
  readonly started: number[] = [];
  connect(node: unknown) {
    this.connections.push(node);
  }
  start(time: number) {
    this.started.push(time);
  }
}

class FakeGain {
  readonly events: Array<[string, number, number]> = [];
  readonly connections: unknown[] = [];
  readonly gain = {
    setValueAtTime: (value: number, time: number) => {
      this.events.push(['set', value, time]);
    },
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
  };
  connect(node: unknown) {
    this.connections.push(node);
  }
}

class FakeAudioContext {
  static readonly instances: FakeAudioContext[] = [];
  state: 'suspended' | 'running' = 'suspended';
  readonly currentTime = 0;
  readonly destination = { name: 'destination' };
  readonly oscillators: Array<{ type: string; frequency: unknown; started: number[] }> = [];
  readonly gains: FakeGain[] = [];
  readonly sources: FakeBufferSource[] = [];
  readonly decoded: number[] = [];
  resumes = 0;
  closes = 0;

  constructor() {
    FakeAudioContext.instances.push(this);
  }
  resume() {
    this.resumes += 1;
    return Promise.resolve();
  }
  close() {
    this.closes += 1;
    return Promise.resolve();
  }
  createOscillator() {
    const osc = {
      type: '',
      frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      started: [] as number[],
      connect() {},
      start(time: number) {
        osc.started.push(time);
      },
      stop() {},
    };
    this.oscillators.push(osc);
    return osc;
  }
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  async decodeAudioData(bytes: ArrayBuffer) {
    this.decoded.push(bytes.byteLength);
    return { duration: 0.5 };
  }
  createBufferSource() {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source;
  }
}

function installAudio(): void {
  (window as unknown as Record<string, unknown>).AudioContext = FakeAudioContext;
}

function stubFetch(responder: (url: string) => Response | Promise<Response>): string[] {
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    return responder(url);
  }) as typeof fetch;
  return calls;
}

function audioResponse(bytes = new Uint8Array([1, 2, 3])): Response {
  return new Response(bytes, { status: 200 });
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  jest.useRealTimers();
  globalThis.fetch = originalFetch;
  primeKabmoSettings({});
  clearCustomSoundCache();
  FakeAudioContext.instances.length = 0;
});

afterAll(() => {
  restoreDomGlobals();
});

describe('soundChoiceForSlot', () => {
  test('reads each slot key and falls back to its shipped default', () => {
    primeKabmoSettings({ notificationSoundDone: 'soft-bell', notificationSoundWait: 'deep-settle' });
    expect(soundChoiceForSlot('done')).toBe('soft-bell');
    expect(soundChoiceForSlot('wait')).toBe('deep-settle');

    primeKabmoSettings({ notificationSoundDone: 'not-a-sound', notificationSoundWait: 'custom:' });
    expect(soundChoiceForSlot('done')).toBe('classic');
    expect(soundChoiceForSlot('wait')).toBe('attention');
  });

  test('keeps an uploaded choice intact', () => {
    primeKabmoSettings({ notificationSoundWait: 'custom:snd-9' });
    expect(soundChoiceForSlot('wait')).toBe('custom:snd-9');
  });
});

describe('preset playback', () => {
  test('plays the selected preset, not always the default', async () => {
    installAudio();
    expect(await playNotificationSoundChoice('bright-arpeggio', 'done')).toBe(true);
    const ctx = FakeAudioContext.instances.at(-1);
    expect(ctx?.oscillators).toHaveLength(3);
    expect(ctx?.oscillators.every((osc) => osc.type === 'sine')).toBe(true);
  });

  test('plays the selected preset at the requested volume', async () => {
    installAudio();
    expect(await playNotificationSoundChoice('bright-arpeggio', 'done', 50)).toBe(true);
    const ctx = FakeAudioContext.instances.at(-1);
    expect(ctx?.gains[0]?.events).toEqual([['set', 0.5, 0]]);
  });
});

describe('uploaded sound playback', () => {
  test('fetches once, decodes and plays the selected upload', async () => {
    installAudio();
    jest.useFakeTimers();
    const calls = stubFetch(() => audioResponse());
    primeKabmoSettings({ notificationSoundDone: 'custom:snd-1' });

    expect(await playSoundForSlot('done')).toBe(true);
    const ctx = FakeAudioContext.instances.at(-1);
    expect(calls).toEqual(['/api/settings/notification-sounds?id=snd-1']);
    expect(ctx?.decoded).toEqual([3]);
    expect(ctx?.sources).toHaveLength(1);
    expect(ctx?.sources[0]?.buffer).toEqual({ duration: 0.5 });
    expect(ctx?.sources[0]?.started).toEqual([0]);

    // A second notification uses the cache: the bytes are not fetched again.
    expect(await playSoundForSlot('done')).toBe(true);
    expect(calls).toHaveLength(1);
    expect(FakeAudioContext.instances).toHaveLength(2);

    jest.advanceTimersByTime(750);
    expect(ctx?.closes).toBe(1);
  });

  test('plays an upload through a master gain at the stored volume', async () => {
    installAudio();
    jest.useFakeTimers();
    const calls = stubFetch(() => audioResponse());
    primeKabmoSettings({ notificationSoundDone: 'custom:snd-1', notificationSoundVolume: 40 });

    expect(await playSoundForSlot('done')).toBe(true);
    const ctx = FakeAudioContext.instances.at(-1);
    expect(calls).toHaveLength(1);
    expect(ctx?.gains[0]?.events).toEqual([['set', 0.4, 0]]);
    expect(ctx?.gains[0]?.connections).toEqual([ctx?.destination]);
    // Normalization sits between the source and the user's volume gain.
    expect(ctx?.gains[1]?.connections).toEqual([ctx?.gains[0]]);
    expect(ctx?.gains[1]?.events).toEqual([['set', 1, 0]]);
    expect(ctx?.sources[0]?.connections).toEqual([ctx?.gains[1]]);
  });

  test('a 404 is reported as false and does not poison the retry', async () => {
    installAudio();
    let requests = 0;
    const calls = stubFetch(() => (++requests === 1 ? new Response('missing', { status: 404 }) : audioResponse()));
    const warn = console.warn;
    console.warn = () => {};
    try {
      expect(await playNotificationSoundChoice('custom:snd-missing', 'done')).toBe(false);
      expect(await playNotificationSoundChoice('custom:snd-missing', 'done')).toBe(true);
      expect(calls).toHaveLength(2);
    } finally {
      console.warn = warn;
    }
  });
});
