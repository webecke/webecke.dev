/**
 * The music (src/music/): the track list against the files in music/, the player's sums
 * (where a looping song is, where a cue picks up, which songs a TV lets go of), the mix's
 * levels (src/soundLevels.ts), and Webecke Quest's cues (src/games/quest/music.ts).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MINIGAME_IDS, type MinigameId } from '../shared/quest/minigames/index';
import type { QuestView } from '../shared/quest/rules';
import { DEFAULT_AUDIO } from '../shared/party/online';
import { INTRO_VOLUME, KINDS, boardCue, minigameCue, questMusic, questSoon } from '../src/games/quest/music';
import { PICK_UP_WITHIN_MS, positionAt, startPoint, toDrop } from '../src/music/timeline';
import { MUSIC_CUES, TRACKS, trackUrl } from '../src/music/tracks';
import { FULL, busGains, finalLevel, gainOf } from '../src/soundLevels';

const MUSIC_DIR = fileURLToPath(new URL('../music/', import.meta.url).href);
const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url).href), 'utf8');

/** An m4a's length in seconds, from its movie header (`mvhd`). */
function m4aSeconds(bytes: Buffer): number {
  const at = bytes.indexOf('mvhd');
  const version = bytes[at + 4];
  return version === 1 ? Number(bytes.readBigUInt64BE(at + 4 + 4 + 16 + 4)) / bytes.readUInt32BE(at + 4 + 4 + 16) : bytes.readUInt32BE(at + 4 + 4 + 8 + 4) / bytes.readUInt32BE(at + 4 + 4 + 8);
}

describe('the track list', () => {
  const files = readdirSync(MUSIC_DIR).sort();

  it('lists every song in music/, and every song it lists is there', () => {
    const listed = Object.values(TRACKS).map((t) => t.file).sort();
    expect(listed).toEqual(files);
    for (const f of files) expect(f).toMatch(/^[a-z0-9-]+\.(m4a|mp3)$/);
  });

  it('names each file for its cue, and only cues there are', () => {
    for (const [cue, t] of Object.entries(TRACKS)) {
      expect(MUSIC_CUES).toContain(cue);
      expect(t.file.replace(/\.(m4a|mp3)$/, '')).toBe(cue);
      expect(trackUrl(cue as (typeof MUSIC_CUES)[number])).toBe(`/music/${t.file}`);
    }
  });

  it('loops inside each song: a lead-in, then the loop, ending before the file does', () => {
    for (const t of Object.values(TRACKS)) {
      const seconds = m4aSeconds(readFileSync(join(MUSIC_DIR, t.file)));
      expect(t.loopStart, t.file).toBeGreaterThanOrEqual(0);
      expect(t.loopEnd - t.loopStart, t.file).toBeGreaterThan(20);
      expect(t.loopEnd, t.file).toBeLessThanOrEqual(seconds);
      expect(t.gain ?? 1).toBeGreaterThan(0);
    }
  });

  it('keeps each song small enough to fetch on a TV (and well under the Worker’s 25 MiB a file)', () => {
    for (const f of files) expect(readFileSync(join(MUSIC_DIR, f)).length, f).toBeLessThan(4 * 1024 * 1024);
  });

  it('plays nothing for a cue with no song', () => {
    const missing = MUSIC_CUES.filter((c) => !TRACKS[c]);
    for (const c of missing) expect(trackUrl(c)).toBeNull();
  });
});

describe('where a looping song is', () => {
  // A lead-in of 1.5 s, then a loop to 61.5 (60 s long), like Arcade Rush.
  const at = (t: number) => positionAt(t, 1.5, 61.5);

  it('plays the lead-in once, then goes round the loop', () => {
    expect(at(0)).toBe(0);
    expect(at(1)).toBe(1);
    expect(at(30)).toBe(30);
    expect(at(61.5)).toBeCloseTo(1.5);
    expect(at(62)).toBeCloseTo(2);
    expect(at(61.5 + 60 * 3 + 10)).toBeCloseTo(11.5);
  });

  it('carries on round the loop from a start inside it, as after a pause', () => {
    // Started at 50 s in (resumed there), 20 s later: 70 → round to 10.
    expect(positionAt(50 + 20, 1.5, 61.5)).toBeCloseTo(10);
    // Paused, picked up again, paused again: the same place as playing straight through.
    const first = positionAt(0 + 100, 1.5, 61.5);
    expect(positionAt(first + 45, 1.5, 61.5)).toBeCloseTo(positionAt(145, 1.5, 61.5));
  });

  it('copes with a song with no loop to speak of', () => {
    expect(positionAt(-5, 1, 10)).toBe(0);
    expect(positionAt(12, 10, 10)).toBe(10);
  });
});

describe('where a cue picks up', () => {
  const now = 1_000_000;
  it('carries on where it was left a little while ago, else starts again', () => {
    expect(startPoint(undefined, now)).toBe(0);
    expect(startPoint({ at: 42.5, when: now - 60_000 }, now)).toBe(42.5);
    expect(startPoint({ at: 42.5, when: now - PICK_UP_WITHIN_MS }, now)).toBe(0);
  });
});

describe('which songs a TV lets go of', () => {
  it('drops the oldest past the limit, never one playing or wanted', () => {
    expect(toDrop(['a', 'b', 'c'], new Set(), 3)).toEqual([]);
    expect(toDrop(['a', 'b', 'c', 'd'], new Set(), 3)).toEqual(['a']);
    expect(toDrop(['a', 'b', 'c', 'd'], new Set(['a']), 3)).toEqual(['b']);
    expect(toDrop(['a', 'b', 'c', 'd', 'e'], new Set(['a', 'b', 'c']), 3)).toEqual(['d', 'e']);
    expect(toDrop(['a', 'b'], new Set(['a', 'b']), 1)).toEqual([]);
  });
});

describe('the mix', () => {
  it('turns a level into a gain on a curve: none, a quarter at the middle, all', () => {
    expect(gainOf(0)).toBe(0);
    expect(gainOf(50)).toBeCloseTo(0.25);
    expect(gainOf(100)).toBe(1);
    expect(gainOf(150)).toBe(1);
    expect(gainOf(-3)).toBe(0);
    expect(gainOf(Number.NaN)).toBe(0);
  });

  it('plays a sound at mute × volume × its bus', () => {
    const levels = { master: 80, music: 50, effects: 100 };
    expect(busGains(levels, false)).toEqual({ master: gainOf(80), music: gainOf(50), effects: 1 });
    expect(finalLevel(levels, false, 'music')).toBeCloseTo(gainOf(80) * gainOf(50));
    expect(finalLevel(levels, false, 'effects')).toBeCloseTo(gainOf(80));
    // A muted TV: nothing, music or effects, whatever the levels.
    expect(busGains(levels, true).master).toBe(0);
    expect(finalLevel(levels, true, 'music')).toBe(0);
    expect(finalLevel(levels, true, 'effects')).toBe(0);
    // The volume at 0 silences both; one bus at 0 silences only it.
    expect(finalLevel({ ...levels, master: 0 }, false, 'effects')).toBe(0);
    expect(finalLevel({ ...levels, music: 0 }, false, 'music')).toBe(0);
    expect(finalLevel({ ...levels, music: 0 }, false, 'effects')).toBeCloseTo(gainOf(80));
  });

  it('is all at full outside a party room, and the room starts with music under the effects', () => {
    expect(finalLevel(FULL, false, 'effects')).toBe(1);
    expect(finalLevel(FULL, false, 'music')).toBe(1);
    expect(finalLevel(DEFAULT_AUDIO, false, 'music')).toBeLessThan(finalLevel(DEFAULT_AUDIO, false, 'effects'));
  });
});

// ---------- Webecke Quest's cues ----------

function view(o: Partial<QuestView> & { mg?: MinigameId; land?: MinigameId }): QuestView {
  return {
    map: 'mountain',
    round: 2,
    rounds: 10,
    double: false,
    phase: 'roll',
    library: false,
    minigame: o.mg ? { id: o.mg } : null,
    wheel: o.land ? { slices: [{ id: 'flock', name: 'Count the Flock' }, { id: o.land, name: o.land }], land: 1 } : null,
    ...o,
  } as unknown as QuestView;
}

describe('Webecke Quest’s music', () => {
  it('plays Team Selection in The Library’s list and results', () => {
    expect(questMusic(view({ phase: 'library', library: true }))).toEqual({ cue: 'lobby' });
    expect(questMusic(view({ phase: 'results', library: true }))).toEqual({ cue: 'lobby' });
    // The Library's wheel keeps it going.
    expect(questMusic(view({ phase: 'wheel', library: true, land: 'dash' }))).toEqual({ cue: 'lobby' });
  });

  it('plays the theme while everyone picks, carries it on into round 1’s card, and ends on it', () => {
    expect(questMusic(view({ phase: 'pick' }))).toEqual({ cue: 'theme' });
    expect(questMusic(view({ phase: 'round', round: 1 }))).toEqual({ cue: 'theme' });
    expect(questMusic(view({ phase: 'bonus' }))).toEqual({ cue: 'theme' });
    expect(questMusic(view({ phase: 'over' }))).toEqual({ cue: 'theme' });
  });

  it('plays the map’s song on the board, the wheel and the payout, and its final version in the last rounds', () => {
    for (const phase of ['round', 'roll', 'fork', 'shop', 'box', 'duel', 'moved', 'wheel', 'payout'] as const) {
      expect(questMusic(view({ phase, map: 'isles' })), phase).toEqual({ cue: 'isles' });
      expect(questMusic(view({ phase, map: 'station', double: true, round: 9 })), phase).toEqual({ cue: 'station-final' });
    }
    expect(boardCue({ map: 'mountain', double: true })).toBe('mountain-final');
  });

  it('plays a minigame’s song quietly on its intro and a duel’s face-off, then full', () => {
    expect(questMusic(view({ phase: 'intro', mg: 'dash' }))).toEqual({ cue: 'arcade', volume: INTRO_VOLUME });
    expect(questMusic(view({ phase: 'minigame', mg: 'dash' }))).toEqual({ cue: 'arcade' });
    expect(questMusic(view({ phase: 'faceoff' }))).toEqual({ cue: 'showdown', volume: INTRO_VOLUME });
    expect(questMusic(view({ phase: 'minigame', mg: 'connect4' }))).toEqual({ cue: 'showdown' });
    // The duel's song goes on through its wheel, and its intro card if the minigame has none.
    const duel = { a: 0, b: 1, stakes: 'marbles' } as const;
    expect(questMusic(view({ phase: 'wheel', duel }))).toEqual({ cue: 'showdown', volume: INTRO_VOLUME });
    expect(questMusic(view({ phase: 'intro', duel, mg: 'quickdraw' }))).toEqual({ cue: 'showdown', volume: INTRO_VOLUME });
    expect(INTRO_VOLUME).toBeCloseTo(0.4);
  });

  it('picks a minigame’s song by its kind', () => {
    expect(minigameCue('sudoku')).toBe('puzzle');
    expect(minigameCue('maki')).toBe('puzzle');
    expect(minigameCue('rps')).toBe('showdown');
    expect(minigameCue('tack')).toBe('showdown');
        expect(minigameCue('flock')).toBe('gameshow');
    expect(minigameCue('followbox')).toBe('gameshow');
    expect(minigameCue('starslice')).toBe('arcade');
  });

  it('is quiet for the minigames people play by ear, keeping the board’s song on their intro', () => {
    for (const id of ['tiles', 'quickdraw', 'copycat', 'stopclock'] as const) {
      expect(minigameCue(id), id).toBeNull();
      expect(questMusic(view({ phase: 'minigame', mg: id })), id).toBeNull();
      expect(questMusic(view({ phase: 'intro', mg: id, map: 'isles' })), id).toEqual({ cue: 'isles', volume: INTRO_VOLUME });
    }
    // A minigame this page doesn't know (a newer build's): quiet too.
    expect(minigameCue('newgame' as MinigameId)).toBeNull();
  });

  it('knows every minigame’s kind, matching the kit it’s built on', () => {
    const KIT: Record<string, string> = { scoreRace: 'score', puzzleRace: 'puzzle', speedDuel: 'duel', watchGame: 'watch', liveGame: 'live' };
    for (const id of MINIGAME_IDS) {
      const src = read(`../shared/quest/minigames/${id}.ts`);
      const kit = Object.keys(KIT).find((k) => new RegExp(`\\b${k}\\s*[<(]`).test(src));
      if (kit) expect(KINDS[id], id).toBe(KIT[kit]);
      else expect(['quickdraw', 'rps', 'trollbridge', 'marblejar'], id).toContain(id);
      expect(KINDS[id], id).toBeDefined();
      // Every cue it plays has a song.
      const cue = minigameCue(id);
      if (cue) expect(TRACKS[cue], id).toBeDefined();
    }
  });

  it('loads the next songs early: the wheel’s pick, and the final version the round before the last ones', () => {
    expect(questSoon(view({ phase: 'wheel', land: 'sudoku' }))).toEqual(['puzzle']);
    expect(questSoon(view({ phase: 'pick' }))).toEqual(['mountain']);
    expect(questSoon(view({ phase: 'roll', round: 7, rounds: 10 }))).toEqual(['mountain-final']);
    expect(questSoon(view({ phase: 'roll', round: 10, rounds: 10, double: true }))).toEqual(['mountain-final', 'theme']);
    expect(questSoon(view({ phase: 'roll', round: 3 }))).toEqual([]);
    expect(questSoon(view({ phase: 'wheel', library: true, land: 'copycat' }))).toEqual([]);
    for (const v of [view({ phase: 'pick' }), view({ phase: 'wheel', land: 'dash', round: 10 })]) expect(questSoon(v).length).toBeLessThanOrEqual(2);
  });
});
