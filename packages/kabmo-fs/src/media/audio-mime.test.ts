/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The audio MIME table and the raw content type it feeds.
 *
 * `getRawContentType` is what `/api/fs/raw` answers with, and a `<audio>`
 * element refuses a type it cannot classify — so every claimed extension must
 * map to an `audio/*` MIME and nothing else may be claimed.
 */

import { describe, expect, test } from 'bun:test';
import { AUDIO_MIME_BY_EXT, getAudioMimeType, getRawContentType } from './mime';

describe('getAudioMimeType', () => {
  test('each claimed extension maps to its audio type', () => {
    expect(getAudioMimeType('track.mp3')).toBe('audio/mpeg');
    expect(getAudioMimeType('track.m4a')).toBe('audio/mp4');
    expect(getAudioMimeType('track.aac')).toBe('audio/aac');
    expect(getAudioMimeType('track.wav')).toBe('audio/wav');
    expect(getAudioMimeType('track.ogg')).toBe('audio/ogg');
    expect(getAudioMimeType('track.oga')).toBe('audio/ogg');
    expect(getAudioMimeType('track.opus')).toBe('audio/ogg');
    expect(getAudioMimeType('track.flac')).toBe('audio/flac');
    expect(getAudioMimeType('track.weba')).toBe('audio/webm');
  });

  test('the extension is matched case-insensitively', () => {
    expect(getAudioMimeType('TRACK.MP3')).toBe('audio/mpeg');
  });

  test('non-audio paths and a missing path are null', () => {
    expect(getAudioMimeType('clip.mp4')).toBeNull();
    expect(getAudioMimeType('photo.png')).toBeNull();
    expect(getAudioMimeType('notes.md')).toBeNull();
    expect(getAudioMimeType(undefined)).toBeNull();
  });

  test('every table value is an audio MIME', () => {
    for (const mime of Object.values(AUDIO_MIME_BY_EXT)) expect(mime.startsWith('audio/')).toBe(true);
  });
});

describe('getRawContentType for audio', () => {
  test('audio extensions are named for the raw route', () => {
    expect(getRawContentType('track.mp3')).toBe('audio/mpeg');
    expect(getRawContentType('track.wav')).toBe('audio/wav');
    expect(getRawContentType('track.flac')).toBe('audio/flac');
  });
});
