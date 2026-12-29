/**
 * Webecke Quest's music on the TV: which song plays when (`questMusic`, a plain function
 * of the view; the TV plays it with `useMusic`, src/music/player.ts).
 *
 * - The Library's list and results: Team Selection (`lobby`).
 * - The pick step (pieces and teams), round 1's card as the Quest opens, and the final
 *   standings: the theme. It carries straight on from the pick step into round 1's card,
 *   since the same cue again changes nothing.
 * - The board (rolling, moving, a fork, the Shop, the Box, picking a rival, a round's card,
 *   the payout, and the minigame wheel): the map's own song, and its final version for the
 *   last rounds, the ones that pay double (`double` in the view).
 * - A minigame's intro card (and a duel's face-off): the minigame's song, quietly
 *   (`INTRO_VOLUME`), then full once it starts.
 * - A minigame: by its kind (`KINDS`): score races `arcade`, puzzle races `puzzle`, speed
 *   duels and Rock Paper Scissors `showdown`, watch games `gameshow`, live ones `arcade`. A minigame
 *   that plays its own notes or that people time by ear has none (`OWN`: Tiles Race, Quick
 *   Draw, Copycat, Stop the Clock); its intro keeps the board's song, quietly.
 *
 * A minigame can have a song of its own: give it a line in `OWN` (a cue, or null for
 * silence). The rules (shared/) know nothing of music.
 */
import type { MinigameId } from '../../../shared/quest/minigames/index';
import { DOUBLE_ROUNDS, type QuestView } from '../../../shared/quest/rules';
import type { MusicCue, MusicPick } from '../../music/tracks';

/** A minigame's intro card plays its song this loud, until it starts. */
export const INTRO_VOLUME = 0.4;

/** What sort of minigame each is: the kit it's built on (shared/quest/kits/), or Quest's own. */
export type MinigameKind = 'score' | 'puzzle' | 'duel' | 'watch' | 'live';

// Keyed by plain id, not MinigameId, so a minigame that leaves the list (or one this page
// doesn't know yet) is simply quiet; tests/music.test.ts checks every listed minigame has a kind.
export const KINDS: Partial<Record<string, MinigameKind>> = {
  quickdraw: 'watch',
  connect4: 'duel',
  dots: 'duel',
  filler: 'duel',
  tack: 'duel',
  rps: 'duel',
  tiles: 'score',
  dash: 'score',
  parry: 'score',
  slinger: 'score',
  buzzybee: 'score',
  turkeytrot: 'score',
  starslice: 'score',
  waddles: 'puzzle',
  sudoku: 'puzzle',
  wordwood: 'puzzle',
  maki: 'puzzle',
  stopclock: 'watch',
  flock: 'watch',
  followbox: 'watch',
  copycat: 'watch',
  trollbridge: 'watch',
  saucer: 'live',
  herd: 'live',
  giant: 'live',
  billy: 'live',
  roundup: 'live',
  marblejar: 'watch',
};

const BY_KIND: Record<MinigameKind, MusicCue> = { live: 'arcade', score: 'arcade', puzzle: 'puzzle', duel: 'showdown', watch: 'gameshow' };

/** Minigames with their own song, or none (null): they play notes of their own, or people listen for the timing. */
export const OWN: Partial<Record<string, MusicCue | null>> = {
  tiles: null,
  quickdraw: null,
  copycat: null,
  stopclock: null,
};

/** A minigame's song, or null for none (one this page doesn't know, from a newer build, too). */
export function minigameCue(id: MinigameId | string): MusicCue | null {
  if (id in OWN) return OWN[id] ?? null;
  const kind = KINDS[id];
  return kind ? BY_KIND[kind] : null;
}

/** The board's song: the map's, or its final version in the last rounds. */
export function boardCue(v: Pick<QuestView, 'map' | 'double'>): MusicCue {
  return `${v.map}${v.double ? '-final' : ''}` as MusicCue;
}

/** What the TV plays now, or null for silence. */
export function questMusic(v: QuestView): MusicPick | null {
  const library = v.library;
  const home: MusicCue = library ? 'lobby' : boardCue(v);
  const mg = v.minigame;
  switch (v.phase) {
    case 'library':
    case 'results':
      return { cue: 'lobby' };
    case 'pick':
    case 'bonus':
    case 'over':
      return { cue: 'theme' };
    case 'round':
      return { cue: v.round === 1 ? 'theme' : home };
    case 'faceoff':
      return { cue: 'showdown', volume: INTRO_VOLUME };
    case 'wheel':
      // A duel keeps its song from the face-off through the wheel.
      return v.duel ? { cue: 'showdown', volume: INTRO_VOLUME } : { cue: home };
    case 'intro':
      return { cue: (mg && minigameCue(mg.id)) ?? (v.duel ? 'showdown' : home), volume: INTRO_VOLUME };
    case 'minigame': {
      const cue = mg ? minigameCue(mg.id) : null;
      return cue ? { cue } : null;
    }
    default:
      return { cue: home };
  }
}

/**
 * Songs likely to be wanted next, to load early (two at most: a TV keeps only a few): the
 * wheel's pick as it spins, the final version of the board's song the round before the
 * last rounds, the theme near the end, and from the pick step the board (the theme is
 * already playing there).
 */
export function questSoon(v: QuestView): MusicCue[] {
  const soon: (MusicCue | null)[] = [];
  if (v.wheel) soon.push(minigameCue(v.wheel.slices[v.wheel.land]?.id as MinigameId));
  if (!v.library) {
    if (v.phase === 'pick') soon.push(boardCue(v));
    if (v.round >= v.rounds - DOUBLE_ROUNDS) soon.push(boardCue({ map: v.map, double: true }));
    if (v.round >= v.rounds) soon.push('theme');
  }
  return [...new Set(soon.filter((c): c is MusicCue => !!c))].slice(0, 2);
}
