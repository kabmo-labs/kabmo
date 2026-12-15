/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import {
  bytesToBase64,
  encodeMonoWav,
  isWavBytes,
  normalizeUploadedSound,
} from '@/client/lib/notifications/sound-file';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

class FakeAudioContext {
  state = 'running';
  sampleRate = 8000;
  decoded: unknown;
  closed = false;

  constructor(buffer?: unknown) {
    this.decoded = buffer;
  }
  async decodeAudioData() {
    return (
      this.decoded ?? {
        numberOfChannels: 1,
        length: 2,
        sampleRate: 8000,
        getChannelData: () => new Float32Array([0, 0.5]),
      }
    );
  }
  close() {
    this.closed = true;
    return Promise.resolve();
  }
  resume() {
    return Promise.resolve();
  }
}

function installAudio(buffer?: unknown): void {
  (window as unknown as Record<string, unknown>).AudioContext = class extends FakeAudioContext {
    constructor() {
      super(buffer);
    }
  };
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).AudioContext;
  delete (window as unknown as Record<string, unknown>).webkitAudioContext;
});

afterAll(() => {
  restoreDomGlobals();
});

describe('WAV normalization', () => {
  test('encodes mono 16-bit PCM with the RIFF header', () => {
    const wav = encodeMonoWav({
      numberOfChannels: 2,
      length: 2,
      sampleRate: 8000,
      getChannelData: (channel) =>
        channel === 0 ? new Float32Array([0, 0.5]) : new Float32Array([0, 0.5]),
    });
    expect(isWavBytes(wav)).toBe(true);
    expect(wav.byteLength).toBe(48);
    const view = new DataView(wav.buffer);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(8000);
    expect(view.getInt16(44, true)).toBe(0);
    // Active RMS 0.5 normalizes to the shared 0.18 target before encoding.
    expect(view.getInt16(46, true)).toBe(5898);
    expect(bytesToBase64(wav.subarray(0, 4))).toBe('UklGRg==');
  });

  test('a non-WAV header is not accepted', () => {
    expect(isWavBytes(new Uint8Array([0x49, 0x44, 0x33]))).toBe(false);
  });

  test('loudness-normalizes quiet and loud uploads to the same level', async () => {
    const quiet = encodeMonoWav({
      numberOfChannels: 1,
      length: 4,
      sampleRate: 8000,
      getChannelData: () => new Float32Array([0, 0.05, -0.05, 0]),
    });
    const loud = encodeMonoWav({
      numberOfChannels: 1,
      length: 4,
      sampleRate: 8000,
      getChannelData: () => new Float32Array([0, 0.8, -0.8, 0]),
    });
    const quietView = new DataView(quiet.buffer);
    const loudView = new DataView(loud.buffer);
    expect(quietView.getInt16(46, true)).toBe(5898);
    expect(loudView.getInt16(46, true)).toBe(5898);
  });

  test('normalizes an uploaded audio file to WAV and keeps its stem', async () => {
    installAudio();
    const file = new File([new Uint8Array([1, 2, 3])], 'My Bell.mp3', { type: 'audio/mpeg' });
    const normalized = await normalizeUploadedSound(file);
    expect(normalized.name).toBe('My Bell.wav');
    expect(normalized.type).toBe('audio/wav');
    const bytes = new Uint8Array(await normalized.arrayBuffer());
    expect(isWavBytes(bytes)).toBe(true);
    expect(bytes.byteLength).toBe(48);
  });

  test('without an AudioContext the original upload is left to the server', async () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'bell.ogg', { type: 'audio/ogg' });
    expect(await normalizeUploadedSound(file)).toBe(file);
  });
});
