// Starting a table game: its steps' addresses (src/table/paths.ts), and the names friends
// on one phone go by (src/table/names.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadNames, namesFor, othersAt, saveNames } from '../src/table/names';
import { tableRoute } from '../src/table/paths';

describe('a table game’s addresses', () => {
  it('has a page for each step of starting a game', () => {
    expect(tableRoute('/connect4', 'connect4')).toEqual({ kind: 'home' });
    expect(tableRoute('/connect4/new', 'connect4')).toEqual({ kind: 'new', step: 'who' });
    for (const step of ['computer', 'friends', 'online']) expect(tableRoute(`/connect4/new/${step}`, 'connect4')).toEqual({ kind: 'new', step });
    expect(tableRoute('/connect4/new/nobody', 'connect4')).toBeNull();
  });

  it('still has its games', () => {
    expect(tableRoute('/runes/play/computer/3/hard', 'runes')).toEqual({ kind: 'computer', foes: 3, level: 'hard' });
    expect(tableRoute('/runes/play/friends/4', 'runes')).toEqual({ kind: 'friends', players: 4 });
    expect(tableRoute('/runes/BCDF', 'runes')).toEqual({ kind: 'table', code: 'BCDF' });
    expect(tableRoute('/runes/BCDF', 'chess')).toBeNull();
  });
});

describe('who else is at a table', () => {
  it('names everyone, and counts the computers', () => {
    expect(othersAt([], 0)).toBe('');
    expect(othersAt(['Ann'], 0)).toBe('Ann');
    expect(othersAt(['Ann', 'Ben', 'Cy'], 0)).toBe('Ann, Ben and Cy');
    expect(othersAt(['Ann'], 1)).toBe('Ann and the computer');
    expect(othersAt(['Ann'], 2)).toBe('Ann and 2 computers');
  });
});

describe('friends’ names', () => {
  afterEach(() => vi.unstubAllGlobals());
  const storage = (kept: Record<string, string> = {}) => vi.stubGlobal('localStorage', { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v) });

  it('remembers them for the next game, and numbers whoever has none', () => {
    storage();
    saveNames([' Ann ', '', 'x'.repeat(30), '']);
    expect(loadNames()).toEqual(['Ann', '', 'x'.repeat(20), '']);
    expect(namesFor(loadNames(), 2, 'wizard')).toEqual(['Ann', 'Wizard 2']);
  });

  it('works with nothing kept, junk, or no storage', () => {
    storage();
    expect(namesFor(loadNames(), 2, 'player')).toEqual(['Player 1', 'Player 2']);
    storage({ 'games:table:v1:names': '{"a":' });
    expect(loadNames()).toEqual(['', '', '', '']);
    vi.stubGlobal('localStorage', undefined);
    saveNames(['Ann']);
    expect(loadNames()).toEqual(['', '', '', '']);
  });
});
