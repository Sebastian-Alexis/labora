import { describe, expect, it } from 'vitest';
import { albumOrder, isAudio, repeatedTitles, savedPosition, trackTitle } from './tracks';

const named = (...names: string[]) => names.map((name) => ({ name }));

describe('albumOrder', () => {
  it('orders by track number rather than by character', () => {
    const files = named('10 Outro.mp3', '2 Second.mp3', '1 Intro.mp3');
    expect(albumOrder(files).map((f) => f.name)).toEqual(['1 Intro.mp3', '2 Second.mp3', '10 Outro.mp3']);
  });

  it('keeps disc one ahead of disc two', () => {
    const files = named('2-01 Later.flac', '1-02 Second.flac', '1-01 First.flac');
    expect(albumOrder(files).map((f) => f.name)).toEqual(['1-01 First.flac', '1-02 Second.flac', '2-01 Later.flac']);
  });

  it('does not reorder the list it was given', () => {
    const files = named('02 b.mp3', '01 a.mp3');
    albumOrder(files);
    expect(files[0]!.name).toBe('02 b.mp3');
  });
});

describe('trackTitle', () => {
  it('drops the extension and the leading track number in its common spellings', () => {
    expect(trackTitle('03 An Ending.mp3')).toBe('An Ending');
    expect(trackTitle('03 - An Ending.flac')).toBe('An Ending');
    expect(trackTitle('3. An Ending.m4a')).toBe('An Ending');
    expect(trackTitle('1-03 An Ending.mp3')).toBe('An Ending');
  });

  it('keeps numbers that are part of the title', () => {
    expect(trackTitle('07 1979.mp3')).toBe('1979');
    expect(trackTitle('1979.mp3')).toBe('1979');
    expect(trackTitle('05 7 Rings.mp3')).toBe('7 Rings');
  });

  it('leaves an unnumbered name alone', () => {
    expect(trackTitle('Weightless.opus')).toBe('Weightless');
  });
});

describe('savedPosition', () => {
  it('restores a position inside the album', () => {
    expect(savedPosition('{"index":4,"time":83.5}', 12)).toEqual({ index: 4, time: 83.5 });
  });

  it('ignores a position past the end of a shorter album', () => {
    expect(savedPosition('{"index":4,"time":83.5}', 4)).toBeNull();
  });

  it('ignores missing, corrupt or nonsensical values', () => {
    expect(savedPosition(null, 12)).toBeNull();
    expect(savedPosition('{oops', 12)).toBeNull();
    expect(savedPosition('{"index":1.5,"time":3}', 12)).toBeNull();
    expect(savedPosition('{"index":1,"time":-3}', 12)).toBeNull();
    expect(savedPosition('{"index":"1","time":3}', 12)).toBeNull();
    expect(savedPosition('{"index":0,"time":0}', 0)).toBeNull();
  });
});

describe('repeatedTitles', () => {
  it('names each title loaded more than once, ignoring case, and nothing else', () => {
    expect(repeatedTitles(['Alpha', 'alpha', 'Beta', 'Gamma', 'Gamma', 'Gamma'])).toEqual(['Alpha', 'Gamma']);
    expect(repeatedTitles(['Alpha', 'Beta'])).toEqual([]);
  });
});

describe('isAudio', () => {
  it('accepts by type, or by extension when the browser reports no type', () => {
    expect(isAudio({ name: 'a.mp3', type: 'audio/mpeg' })).toBe(true);
    expect(isAudio({ name: 'a.FLAC', type: '' })).toBe(true);
  });

  it('rejects the cover art and playlist files that sit in album folders', () => {
    expect(isAudio({ name: 'cover.jpg', type: 'image/jpeg' })).toBe(false);
    expect(isAudio({ name: 'album.m3u', type: '' })).toBe(false);
    expect(isAudio({ name: '.DS_Store', type: '' })).toBe(false);
  });
});
