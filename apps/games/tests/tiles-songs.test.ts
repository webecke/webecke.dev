// Tiles' song catalog, melody cursor, and the song kept on the phone.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SONG, SONG_KEY, SONGS, createMelody, loadSongId, saveSongId, songById } from '../src/games/tiles/songs';

class MemoryStorage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, String(value));
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
  clear() {
    this.data.clear();
  }
}

describe('the song catalog', () => {
  it('has 6 to 8 songs, Ode to Joy first', () => {
    expect(SONGS.length).toBeGreaterThanOrEqual(6);
    expect(SONGS.length).toBeLessThanOrEqual(8);
    expect(SONGS[0]).toBe(DEFAULT_SONG);
    expect(DEFAULT_SONG.id).toBe('ode-to-joy');
    expect(DEFAULT_SONG.title).toBe('Ode to Joy');
  });

  it('gives every song a unique id, a non-empty title, and a valid semitone list', () => {
    const ids = SONGS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const song of SONGS) {
      expect(song.id.length).toBeGreaterThan(0);
      expect(song.title.trim().length).toBeGreaterThan(0);
      expect(song.notes.length).toBeGreaterThan(0);
      for (const n of song.notes) {
        expect(Number.isInteger(n)).toBe(true);
        expect(n).toBeGreaterThanOrEqual(-24);
        expect(n).toBeLessThanOrEqual(36);
      }
    }
  });

  it('keeps Ode to Joy as the original Tiles tune', () => {
    expect([...DEFAULT_SONG.notes]).toEqual([
      4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 4, 2, 2,
      4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 2, 0, 0,
      2, 2, 4, 0, 2, 4, 5, 4, 0, 2, 4, 5, 4, 2, 0, 2, -5,
      4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 2, 0, 0,
    ]);
  });

  it('looks a song up by id, and falls back to Ode to Joy', () => {
    expect(songById('twinkle').title).toBe('Twinkle Twinkle Little Star');
    expect(songById('fur-elise').id).toBe('fur-elise');
    expect(songById(null)).toBe(DEFAULT_SONG);
    expect(songById(undefined)).toBe(DEFAULT_SONG);
    expect(songById('')).toBe(DEFAULT_SONG);
    expect(songById('not-a-song')).toBe(DEFAULT_SONG);
  });
});

describe('playing a song', () => {
  it('walks the notes in order and wraps round', () => {
    const melody = createMelody('twinkle');
    const song = songById('twinkle');
    const heard = Array.from({ length: song.notes.length + 3 }, () => melody.next());
    expect(heard.slice(0, song.notes.length)).toEqual([...song.notes]);
    expect(heard.slice(song.notes.length)).toEqual(song.notes.slice(0, 3));
    expect(melody.played()).toBe(song.notes.length + 3);
  });

  it('starts Ode to Joy on E, E, F, G', () => {
    const melody = createMelody();
    expect([melody.next(), melody.next(), melody.next(), melody.next()]).toEqual([4, 4, 5, 7]);
  });

  it('resets to the first note of the current song', () => {
    const melody = createMelody('ode-to-joy');
    melody.next();
    melody.next();
    melody.reset();
    expect(melody.played()).toBe(0);
    expect(melody.peek()).toBe(4);
    expect(melody.next()).toBe(4);
  });

  it('switching songs starts the new tune from note 0', () => {
    const melody = createMelody('ode-to-joy');
    melody.next();
    melody.next();
    melody.next();
    melody.setSong('greensleeves');
    expect(melody.song().id).toBe('greensleeves');
    expect(melody.played()).toBe(0);
    expect(melody.next()).toBe(songById('greensleeves').notes[0]);
    melody.setSong('not-a-song');
    expect(melody.song()).toBe(DEFAULT_SONG);
    expect(melody.played()).toBe(0);
    expect(melody.next()).toBe(DEFAULT_SONG.notes[0]);
  });
});

describe('the song kept on the phone', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new MemoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('falls back to Ode to Joy when nothing is saved, or the value is unknown', () => {
    expect(loadSongId()).toBe(DEFAULT_SONG.id);
    localStorage.setItem(SONG_KEY, 'gone');
    expect(loadSongId()).toBe(DEFAULT_SONG.id);
  });

  it('remembers a known song, and stores the fallback id for an unknown one', () => {
    saveSongId('minuet-in-g');
    expect(localStorage.getItem(SONG_KEY)).toBe('minuet-in-g');
    expect(loadSongId()).toBe('minuet-in-g');
    saveSongId('nope');
    expect(localStorage.getItem(SONG_KEY)).toBe(DEFAULT_SONG.id);
    expect(loadSongId()).toBe(DEFAULT_SONG.id);
  });

  it('falls back to Ode to Joy when storage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    });
    expect(loadSongId()).toBe(DEFAULT_SONG.id);
    expect(() => saveSongId('twinkle')).not.toThrow();
  });
});
